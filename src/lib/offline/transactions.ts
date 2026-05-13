/**
 * Dorex Offline Transaction Engine
 * Creates, signs, and queues transactions for deferred settlement
 */
import { v4 as uuidv4 } from 'uuid';
import {
  buildPaymentTransaction,
  signTransaction,
  verifySignedXDR,
  getAccountSequence,
} from '@/lib/stellar/sdk';
import {
  generateNonce,
  generateReplayToken,
  sha256,
  signPayload,
  b64ToUint8,
} from '@/lib/crypto/encryption';
import {
  TransactionDB,
  SyncQueueDB,
  ReplayTokenDB,
  SettingsDB,
} from '@/lib/offline/database';
import { getSecretKey, getOrCreateDeviceIdentity } from '@/lib/offline/wallet';
import { WalletDB } from '@/lib/offline/database';
import type { OfflineTransaction, TransferMethod, PaymentRequest } from '@/types';

const DEFAULT_SPENDING_LIMIT = '100'; // XLM
const TX_VALIDITY_WINDOW_MS = 30 * 60 * 1000; // 30 minutes

// ─── Transaction Creation ─────────────────────────────────────────────────────
export interface CreateTransactionParams {
  walletId: string;
  pin: string;
  receiverPublicKey: string;
  amount: string;
  asset?: string;
  assetIssuer?: string;
  memo?: string;
  transferMethod: TransferMethod;
}

export async function createOfflineTransaction(
  params: CreateTransactionParams
): Promise<OfflineTransaction> {
  const {
    walletId,
    pin,
    receiverPublicKey,
    amount,
    asset = 'XLM',
    assetIssuer,
    memo,
    transferMethod,
  } = params;

  // Load wallet
  const wallet = await WalletDB.getById(walletId);
  if (!wallet) throw new Error('Wallet not found');

  // Validate spending limits
  await validateSpendingLimits(wallet.publicKey, amount);

  // Get secret key
  const secretKey = await getSecretKey(walletId, pin);

  // Get device identity for signing
  const device = await getOrCreateDeviceIdentity();

  // Generate replay protection token
  const nonce = generateNonce();
  const replayToken = generateReplayToken();

  // Check for nonce collision (replay attack prevention)
  const nonceExists = await TransactionDB.checkNonceExists(nonce);
  if (nonceExists) throw new Error('Nonce collision — please retry');

  // Try to get sequence number (offline: use stored, online: fetch live)
  let sequenceOverride: string | undefined;
  const isOnline = navigator.onLine;

  if (!isOnline) {
    // Use locally stored sequence (incremented from last known)
    const lastSeq = await SettingsDB.get<string>(`seq_${wallet.publicKey}`);
    if (lastSeq) {
      // Increment for offline use
      sequenceOverride = (BigInt(lastSeq) + 1n).toString();
    }
    // If no sequence known, transaction will be built without it and submitted later
  } else {
    const liveSeq = await getAccountSequence(wallet.publicKey, wallet.network);
    if (liveSeq) {
      sequenceOverride = liveSeq;
      // Cache for offline use
      await SettingsDB.set(`seq_${wallet.publicKey}`, liveSeq);
    }
  }

  // Build the transaction
  const stellarTx = await buildPaymentTransaction({
    senderPublicKey: wallet.publicKey,
    receiverPublicKey,
    amount,
    asset,
    assetIssuer,
    memo,
    network: wallet.network,
    sequenceOverride,
  });

  // Sign the transaction
  const signedXDR = signTransaction(stellarTx, secretKey, wallet.network);

  // Sign payload with device key for identity verification
  const payloadToSign = `${wallet.publicKey}:${receiverPublicKey}:${amount}:${nonce}`;
  const enc = new TextEncoder();
  const deviceSecretB64 = await getDeviceSigningKey();
  const deviceSig = deviceSecretB64
    ? uint8ToB64Util(signPayload(enc.encode(payloadToSign), b64ToUint8(deviceSecretB64)))
    : undefined;

  const now = Date.now();
  const tx: OfflineTransaction = {
    id: uuidv4(),
    type: 'send',
    status: isOnline ? 'pending_sync' : 'pending_local',
    transferMethod,
    senderPublicKey: wallet.publicKey,
    receiverPublicKey,
    amount,
    asset,
    assetIssuer,
    memo,
    signedXDR,
    createdAt: now,
    signedAt: now,
    expiresAt: now + TX_VALIDITY_WINDOW_MS,
    deviceId: device.deviceId,
    nonce,
    replayToken,
    retryCount: 0,
    senderDeviceSignature: deviceSig,
  };

  await TransactionDB.save(tx);

  // Enqueue for sync
  await SyncQueueDB.enqueue({
    id: uuidv4(),
    transactionId: tx.id,
    priority: 10,
    addedAt: now,
    attempts: 0,
    nextRetryAt: now,
  });

  return tx;
}

// ─── Receive Transaction (verify incoming) ────────────────────────────────────
export async function receiveTransaction(
  signedXDR: string,
  metadata: Omit<OfflineTransaction, 'id' | 'status' | 'createdAt' | 'expiresAt' | 'deviceId' | 'retryCount'>
): Promise<OfflineTransaction> {
  const wallet = await WalletDB.getActive();
  if (!wallet) throw new Error('No active wallet');

  // Verify the signed XDR
  const verification = verifySignedXDR(signedXDR, metadata.senderPublicKey, wallet.network);
  if (!verification.valid) {
    throw new Error(`Invalid transaction: ${verification.reason}`);
  }

  // Check replay token
  const tokenUsed = await ReplayTokenDB.isUsed(metadata.replayToken);
  if (tokenUsed) {
    throw new Error('Replay token already used — possible double-spend attempt');
  }
  await ReplayTokenDB.markUsed(metadata.replayToken, metadata.id ?? uuidv4());

  const device = await getOrCreateDeviceIdentity();
  const now = Date.now();

  const tx: OfflineTransaction = {
    ...metadata,
    id: uuidv4(),
    signedXDR,
    type: 'receive',
    status: 'pending_local',
    createdAt: now,
    expiresAt: now + TX_VALIDITY_WINDOW_MS,
    deviceId: device.deviceId,
    retryCount: 0,
  };

  await TransactionDB.save(tx);

  // Enqueue for sync
  await SyncQueueDB.enqueue({
    id: uuidv4(),
    transactionId: tx.id,
    priority: 10,
    addedAt: now,
    attempts: 0,
    nextRetryAt: now,
  });

  return tx;
}

// ─── Payment Request Creation ─────────────────────────────────────────────────
export async function createPaymentRequest(
  walletId: string,
  amount: string,
  asset = 'XLM',
  memo?: string
): Promise<PaymentRequest> {
  const wallet = await WalletDB.getById(walletId);
  if (!wallet) throw new Error('Wallet not found');

  const now = Date.now();
  const request: PaymentRequest = {
    id: uuidv4(),
    requestorPublicKey: wallet.publicKey,
    amount,
    asset,
    memo,
    expiresAt: now + TX_VALIDITY_WINDOW_MS,
    createdAt: now,
  };

  return request;
}

// ─── Spending Limit Validation ────────────────────────────────────────────────
async function validateSpendingLimits(senderPublicKey: string, amount: string): Promise<void> {
  const limit = (await SettingsDB.get<string>('offlineSpendingLimit')) ?? DEFAULT_SPENDING_LIMIT;
  const dailyLimit = (await SettingsDB.get<string>('dailyOfflineLimit')) ?? '500';

  const amountFloat = parseFloat(amount);

  if (amountFloat > parseFloat(limit)) {
    throw new Error(`Amount exceeds offline spending limit of ${limit} XLM`);
  }

  // Check daily limit
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dayStart = today.getTime();

  const todayTxs = await TransactionDB.getAll();
  const dailySent = todayTxs
    .filter(
      (t) =>
        t.senderPublicKey === senderPublicKey &&
        t.createdAt >= dayStart &&
        t.status !== 'failed' &&
        t.status !== 'expired'
    )
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  if (dailySent + amountFloat > parseFloat(dailyLimit)) {
    throw new Error(`Daily offline limit of ${dailyLimit} XLM would be exceeded`);
  }
}

// ─── Transaction Expiry Check ─────────────────────────────────────────────────
export async function markExpiredTransactions(): Promise<void> {
  const pending = await TransactionDB.getPending();
  const now = Date.now();

  for (const tx of pending) {
    if (tx.expiresAt < now) {
      await TransactionDB.updateStatus(tx.id, 'expired');
      await SyncQueueDB.remove(tx.id);
    }
  }
}

// ─── QR Payload Encoding ──────────────────────────────────────────────────────
export function encodeQRPayload(request: PaymentRequest): string {
  const qr = {
    v: 1,
    t: 'req',
    pk: request.requestorPublicKey,
    amt: request.amount,
    ast: request.asset,
    memo: request.memo,
    exp: request.expiresAt,
    nonce: generateNonce(),
  };
  return `dorex:${btoa(JSON.stringify(qr))}`;
}

export function decodeQRPayload(qrData: string): PaymentRequest | null {
  try {
    const raw = qrData.replace('dorex:', '');
    const decoded = JSON.parse(atob(raw));
    return {
      id: uuidv4(),
      requestorPublicKey: decoded.pk,
      amount: decoded.amt,
      asset: decoded.ast ?? 'XLM',
      memo: decoded.memo,
      expiresAt: decoded.exp,
      createdAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export function encodeSignedPaymentQR(tx: OfflineTransaction): string {
  const payload = {
    v: 1,
    t: 'pay',
    id: tx.id,
    from: tx.senderPublicKey,
    to: tx.receiverPublicKey,
    amt: tx.amount,
    ast: tx.asset,
    xdr: tx.signedXDR,
    nonce: tx.nonce,
    token: tx.replayToken,
    ts: tx.createdAt,
    exp: tx.expiresAt,
  };
  return `dorex:${btoa(JSON.stringify(payload))}`;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
async function getDeviceSigningKey(): Promise<string | null> {
  try {
    const { SettingsDB: SDB } = await import('@/lib/offline/database');
    const identity = await SDB.get<{ encryptedPrivateKey: string; publicKey: string }>('dorex_device_id');
    if (!identity) return null;
    const { SettingsDB: SDB2 } = await import('@/lib/offline/database');
    const pin = await SDB2.get<string>('dorex_pin_hash') ?? 'dorex_default';
    const { decryptData } = await import('@/lib/crypto/encryption');
    const encrypted = JSON.parse(identity.encryptedPrivateKey);
    return decryptData(encrypted, pin);
  } catch {
    return null;
  }
}

function uint8ToB64Util(arr: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < arr.length; i++) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary);
}
