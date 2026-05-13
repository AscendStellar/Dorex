/**
 * Cryptographic utilities for Dorex
 * Uses Web Crypto API (native browser) for AES-GCM encryption
 */
import nacl from 'tweetnacl';

// ─── AES-GCM Encryption ───────────────────────────────────────────────────────
const ALGO = 'AES-GCM';
const KEY_LEN = 256;

export interface EncryptedPayload {
  ciphertext: string;  // base64
  iv: string;          // base64
  salt: string;        // base64
  version: number;
}

/**
 * Derive an AES-GCM key from a PIN/password using PBKDF2
 */
async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 310_000,   // NIST recommended minimum
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: ALGO, length: KEY_LEN },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptData(plaintext: string, password: string): Promise<EncryptedPayload> {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: ALGO, iv },
    key,
    enc.encode(plaintext)
  );

  return {
    ciphertext: bufToB64(cipherBuffer),
    iv: bufToB64(iv),
    salt: bufToB64(salt),
    version: 1,
  };
}

export async function decryptData(payload: EncryptedPayload, password: string): Promise<string> {
  const iv = b64ToBuf(payload.iv);
  const salt = b64ToBuf(payload.salt);
  const ciphertext = b64ToBuf(payload.ciphertext);
  const key = await deriveKey(password, new Uint8Array(salt));

  const plainBuffer = await crypto.subtle.decrypt(
    { name: ALGO, iv: new Uint8Array(iv) },
    key,
    ciphertext
  );

  return new TextDecoder().decode(plainBuffer);
}

// ─── Device Identity (Ed25519 via TweetNaCl) ───────────────────────────────────
export function generateDeviceKeypair(): { publicKey: Uint8Array; secretKey: Uint8Array } {
  return nacl.sign.keyPair();
}

export function signPayload(payload: Uint8Array, secretKey: Uint8Array): Uint8Array {
  return nacl.sign.detached(payload, secretKey);
}

export function verifySignature(
  payload: Uint8Array,
  signature: Uint8Array,
  publicKey: Uint8Array
): boolean {
  return nacl.sign.detached.verify(payload, signature, publicKey);
}

// ─── SHA-256 Hashing ──────────────────────────────────────────────────────────
export async function sha256(data: string): Promise<string> {
  const enc = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest('SHA-256', enc.encode(data));
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ─── Nonce Generation ─────────────────────────────────────────────────────────
export function generateNonce(): string {
  const arr = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateReplayToken(): string {
  const arr = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ─── Device Fingerprint ───────────────────────────────────────────────────────
export async function getDeviceFingerprint(): Promise<string> {
  const attrs = [
    navigator.userAgent,
    navigator.language,
    screen.width.toString(),
    screen.height.toString(),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    navigator.hardwareConcurrency?.toString() ?? '',
  ].join('|');
  return sha256(attrs);
}

// ─── Utility Functions ────────────────────────────────────────────────────────
export function bufToB64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function b64ToBuf(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function uint8ToB64(arr: Uint8Array): string {
  return bufToB64(arr.buffer);
}

export function b64ToUint8(b64: string): Uint8Array {
  return new Uint8Array(b64ToBuf(b64));
}

// ─── Checksum for transfer payload integrity ───────────────────────────────────
export async function createChecksum(payload: string): Promise<string> {
  return (await sha256(payload)).substring(0, 16);
}

export async function verifyChecksum(payload: string, checksum: string): Promise<boolean> {
  const computed = await createChecksum(payload);
  return computed === checksum;
}
