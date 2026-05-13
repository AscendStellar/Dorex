/**
 * Stellar SDK integration for Dorex
 * Handles wallet creation, transaction building, signing, and submission
 */
import * as StellarSdk from '@stellar/stellar-sdk';
import type { OfflineTransaction, WalletBalance } from '@/types';

export type Network = 'testnet' | 'mainnet';

const HORIZON_URLS: Record<Network, string> = {
  testnet: 'https://horizon-testnet.stellar.org',
  mainnet: 'https://horizon.stellar.org',
};

const PASSPHRASE: Record<Network, string> = {
  testnet: StellarSdk.Networks.TESTNET,
  mainnet: StellarSdk.Networks.PUBLIC,
};

// Offline transaction validity: 30 minutes
const TX_TIMEOUT_SECONDS = 60 * 30;

export function getServer(network: Network): StellarSdk.Horizon.Server {
  return new StellarSdk.Horizon.Server(HORIZON_URLS[network]);
}

// ─── Keypair Operations ───────────────────────────────────────────────────────
export function generateKeypair(): { publicKey: string; secretKey: string } {
  const kp = StellarSdk.Keypair.random();
  return { publicKey: kp.publicKey(), secretKey: kp.secret() };
}

export function keypairFromSecret(secretKey: string): StellarSdk.Keypair {
  return StellarSdk.Keypair.fromSecret(secretKey);
}

export function isValidPublicKey(key: string): boolean {
  try {
    StellarSdk.Keypair.fromPublicKey(key);
    return true;
  } catch {
    return false;
  }
}

export function isValidSecretKey(key: string): boolean {
  try {
    StellarSdk.Keypair.fromSecret(key);
    return true;
  } catch {
    return false;
  }
}

// ─── Account Operations ───────────────────────────────────────────────────────
export async function getAccountBalances(
  publicKey: string,
  network: Network
): Promise<WalletBalance[]> {
  const server = getServer(network);
  const account = await server.loadAccount(publicKey);
  return account.balances.map((b) => ({
    asset: b.asset_type === 'native' ? 'XLM' : (b as StellarSdk.Horizon.HorizonApi.BalanceLine).asset_code ?? 'UNKNOWN',
    balance: b.balance,
    assetCode: b.asset_type !== 'native' ? (b as StellarSdk.Horizon.HorizonApi.BalanceLine).asset_code : undefined,
    assetIssuer: b.asset_type !== 'native' ? (b as StellarSdk.Horizon.HorizonApi.BalanceLine).asset_issuer : undefined,
  }));
}

export async function getAccountDetails(publicKey: string, network: Network) {
  const server = getServer(network);
  return server.loadAccount(publicKey);
}

// ─── Transaction Building ─────────────────────────────────────────────────────
export interface BuildTransactionParams {
  senderPublicKey: string;
  receiverPublicKey: string;
  amount: string;
  asset?: string;        // 'XLM' or asset code
  assetIssuer?: string;
  memo?: string;
  network: Network;
  sequenceOverride?: string; // For offline tx, inject known sequence
}

/**
 * Build a Stellar payment transaction.
 * If sequenceOverride is provided (offline mode), uses that sequence number.
 * Otherwise fetches the live sequence from Horizon.
 */
export async function buildPaymentTransaction(
  params: BuildTransactionParams
): Promise<StellarSdk.Transaction> {
  const { senderPublicKey, receiverPublicKey, amount, asset = 'XLM', assetIssuer, memo, network, sequenceOverride } = params;

  let account: StellarSdk.Account;

  if (sequenceOverride) {
    account = new StellarSdk.Account(senderPublicKey, sequenceOverride);
  } else {
    const server = getServer(network);
    const horizonAccount = await server.loadAccount(senderPublicKey);
    account = new StellarSdk.Account(senderPublicKey, horizonAccount.sequenceNumber());
  }

  const paymentAsset = asset === 'XLM'
    ? StellarSdk.Asset.native()
    : new StellarSdk.Asset(asset, assetIssuer!);

  const builder = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: PASSPHRASE[network],
  })
    .addOperation(
      StellarSdk.Operation.payment({
        destination: receiverPublicKey,
        asset: paymentAsset,
        amount,
      })
    )
    .setTimeout(TX_TIMEOUT_SECONDS);

  if (memo) {
    builder.addMemo(StellarSdk.Memo.text(memo));
  }

  return builder.build();
}

// ─── Transaction Signing ──────────────────────────────────────────────────────
export function signTransaction(
  transaction: StellarSdk.Transaction,
  secretKey: string,
  network: Network
): string {
  const keypair = StellarSdk.Keypair.fromSecret(secretKey);
  transaction.sign(keypair);
  return transaction.toXDR();
}

export function transactionFromXDR(xdr: string, network: Network): StellarSdk.Transaction {
  return StellarSdk.TransactionBuilder.fromXDR(xdr, PASSPHRASE[network]) as StellarSdk.Transaction;
}

// ─── Transaction Submission ───────────────────────────────────────────────────
export interface SubmitResult {
  success: boolean;
  hash?: string;
  error?: string;
  errorCode?: string;
}

export async function submitTransaction(
  xdr: string,
  network: Network
): Promise<SubmitResult> {
  try {
    const server = getServer(network);
    const tx = transactionFromXDR(xdr, network);
    const result = await server.submitTransaction(tx);
    return { success: true, hash: result.hash };
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'response' in err) {
      const httpErr = err as { response: { data: { extras?: { result_codes?: { transaction?: string } } } } };
      const code = httpErr.response?.data?.extras?.result_codes?.transaction;
      return {
        success: false,
        error: 'Transaction failed on Stellar network',
        errorCode: code,
      };
    }
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}

// ─── Transaction Verification ─────────────────────────────────────────────────
export function verifySignedXDR(
  xdr: string,
  expectedSenderPublicKey: string,
  network: Network
): { valid: boolean; reason?: string } {
  try {
    const tx = transactionFromXDR(xdr, network);

    // Check signatures
    const keypair = StellarSdk.Keypair.fromPublicKey(expectedSenderPublicKey);
    const txHash = tx.hash();
    const signatures = tx.signatures;

    if (signatures.length === 0) {
      return { valid: false, reason: 'No signatures found' };
    }

    const sigValid = signatures.some((sig) => {
      try {
        return keypair.verify(txHash, sig.signature());
      } catch {
        return false;
      }
    });

    if (!sigValid) {
      return { valid: false, reason: 'Signature verification failed' };
    }

    // Check expiry
    const timeBounds = tx.timeBounds;
    if (timeBounds) {
      const now = Math.floor(Date.now() / 1000);
      if (parseInt(timeBounds.maxTime) < now) {
        return { valid: false, reason: 'Transaction has expired' };
      }
    }

    return { valid: true };
  } catch (e) {
    return { valid: false, reason: `Parse error: ${e}` };
  }
}

// ─── Horizon Health Check ─────────────────────────────────────────────────────
export async function checkHorizonConnectivity(network: Network): Promise<boolean> {
  try {
    const server = getServer(network);
    await server.serverInfo();
    return true;
  } catch {
    return false;
  }
}

// ─── Friendbot (Testnet only) ─────────────────────────────────────────────────
export async function fundTestnetAccount(publicKey: string): Promise<boolean> {
  try {
    const res = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`);
    return res.ok;
  } catch {
    return false;
  }
}

// ─── Account sequence fetch (for offline tx building) ─────────────────────────
export async function getAccountSequence(publicKey: string, network: Network): Promise<string | null> {
  try {
    const server = getServer(network);
    const acc = await server.loadAccount(publicKey);
    return acc.sequenceNumber();
  } catch {
    return null;
  }
}
