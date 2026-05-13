/**
 * Dorex Wallet Manager
 * Handles wallet lifecycle: create, import, balance, security
 */
import { v4 as uuidv4 } from 'uuid';
import { generateKeypair, keypairFromSecret, isValidSecretKey, getAccountBalances, fundTestnetAccount } from '@/lib/stellar/sdk';
import { encryptData, decryptData, getDeviceFingerprint, generateDeviceKeypair, uint8ToB64, b64ToUint8 } from '@/lib/crypto/encryption';
import { WalletDB, SettingsDB } from '@/lib/offline/database';
import type { DorexWallet, DeviceIdentity } from '@/types';

const PIN_STORAGE_KEY = 'dorex_pin_hash';
const DEVICE_ID_KEY = 'dorex_device_id';

// ─── PIN Management ───────────────────────────────────────────────────────────
export async function hashPin(pin: string): Promise<string> {
  const enc = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest('SHA-256', enc.encode(`dorex_pin_v1:${pin}`));
  return Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function savePin(pin: string): Promise<void> {
  const hashed = await hashPin(pin);
  await SettingsDB.set(PIN_STORAGE_KEY, hashed);
}

export async function verifyPin(pin: string): Promise<boolean> {
  const stored = await SettingsDB.get<string>(PIN_STORAGE_KEY);
  if (!stored) return false;
  const hashed = await hashPin(pin);
  return hashed === stored;
}

export async function isPinSet(): Promise<boolean> {
  const stored = await SettingsDB.get<string>(PIN_STORAGE_KEY);
  return !!stored;
}

// ─── Wallet Creation ──────────────────────────────────────────────────────────
export async function createWallet(
  label: string,
  pin: string,
  network: 'testnet' | 'mainnet' = 'testnet'
): Promise<DorexWallet> {
  const { publicKey, secretKey } = generateKeypair();
  const encrypted = await encryptData(secretKey, pin);

  const wallet: DorexWallet = {
    id: uuidv4(),
    publicKey,
    encryptedSecretKey: JSON.stringify(encrypted),
    label,
    network,
    createdAt: Date.now(),
    lastSynced: null,
    balance: '0',
    isActive: true,
  };

  // Deactivate others
  const existing = await WalletDB.getAll();
  for (const w of existing) {
    if (w.isActive) {
      w.isActive = false;
      await WalletDB.save(w);
    }
  }

  await WalletDB.save(wallet);

  // Auto-fund testnet wallet
  if (network === 'testnet') {
    fundTestnetAccount(publicKey).catch(() => {});
  }

  return wallet;
}

// ─── Wallet Import ────────────────────────────────────────────────────────────
export async function importWallet(
  secretKey: string,
  label: string,
  pin: string,
  network: 'testnet' | 'mainnet' = 'testnet'
): Promise<DorexWallet> {
  if (!isValidSecretKey(secretKey)) {
    throw new Error('Invalid Stellar secret key');
  }

  const kp = keypairFromSecret(secretKey);
  const publicKey = kp.publicKey();

  // Check for duplicate
  const existing = await WalletDB.getAll();
  const duplicate = existing.find((w) => w.publicKey === publicKey && w.network === network);
  if (duplicate) {
    throw new Error('Wallet already exists in Dorex');
  }

  const encrypted = await encryptData(secretKey, pin);

  const wallet: DorexWallet = {
    id: uuidv4(),
    publicKey,
    encryptedSecretKey: JSON.stringify(encrypted),
    label,
    network,
    createdAt: Date.now(),
    lastSynced: null,
    balance: '0',
    isActive: true,
  };

  for (const w of existing) {
    if (w.isActive) {
      w.isActive = false;
      await WalletDB.save(w);
    }
  }

  await WalletDB.save(wallet);
  return wallet;
}

// ─── Secret Key Access ────────────────────────────────────────────────────────
export async function getSecretKey(walletId: string, pin: string): Promise<string> {
  const wallet = await WalletDB.getById(walletId);
  if (!wallet) throw new Error('Wallet not found');

  const pinValid = await verifyPin(pin);
  if (!pinValid) throw new Error('Invalid PIN');

  const encrypted = JSON.parse(wallet.encryptedSecretKey);
  return decryptData(encrypted, pin);
}

// ─── Balance Refresh ──────────────────────────────────────────────────────────
export async function refreshWalletBalance(walletId: string): Promise<string> {
  const wallet = await WalletDB.getById(walletId);
  if (!wallet) throw new Error('Wallet not found');

  const balances = await getAccountBalances(wallet.publicKey, wallet.network);
  const xlm = balances.find((b) => b.asset === 'XLM');
  const balance = xlm?.balance ?? '0';

  await WalletDB.updateBalance(walletId, balance);
  return balance;
}

// ─── Device Identity ──────────────────────────────────────────────────────────
export async function getOrCreateDeviceIdentity(): Promise<DeviceIdentity> {
  const existing = await SettingsDB.get<DeviceIdentity>(DEVICE_ID_KEY);
  if (existing) return existing;

  const keypair = generateDeviceKeypair();
  const fingerprint = await getDeviceFingerprint();
  const enc = new TextEncoder();
  const pin = await SettingsDB.get<string>(PIN_STORAGE_KEY) ?? 'dorex_default';
  const encrypted = await encryptData(uint8ToB64(keypair.secretKey), pin);

  const identity: DeviceIdentity = {
    deviceId: crypto.randomUUID(),
    publicKey: uint8ToB64(keypair.publicKey),
    encryptedPrivateKey: JSON.stringify(encrypted),
    createdAt: Date.now(),
    fingerprint,
  };

  await SettingsDB.set(DEVICE_ID_KEY, identity);
  return identity;
}

export async function signWithDevice(payload: string): Promise<string> {
  const identity = await getOrCreateDeviceIdentity();
  const pin = await SettingsDB.get<string>(PIN_STORAGE_KEY) ?? 'dorex_default';
  const encrypted = JSON.parse(identity.encryptedPrivateKey);
  const secretKeyB64 = await decryptData(encrypted, pin);
  const secretKey = b64ToUint8(secretKeyB64);

  const { signPayload } = await import('@/lib/crypto/encryption');
  const enc = new TextEncoder();
  const sig = signPayload(enc.encode(payload), secretKey);
  const { uint8ToB64: u8b64 } = await import('@/lib/crypto/encryption');
  return u8b64(sig);
}
