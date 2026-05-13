// ─── Wallet ───────────────────────────────────────────────────────────────────
export interface DorexWallet {
  id: string;
  publicKey: string;
  encryptedSecretKey: string; // AES-GCM encrypted
  label: string;
  network: 'testnet' | 'mainnet';
  createdAt: number;
  lastSynced: number | null;
  balance: string; // XLM balance as string
  isActive: boolean;
}

export interface WalletBalance {
  asset: string;
  balance: string;
  assetCode?: string;
  assetIssuer?: string;
}

// ─── Transactions ─────────────────────────────────────────────────────────────
export type TransactionStatus =
  | 'pending_local'    // Created offline, not yet synced
  | 'pending_sync'     // Queued for sync, internet available
  | 'submitted'        // Submitted to Horizon
  | 'confirmed'        // Confirmed on-chain
  | 'failed'           // Failed on-chain
  | 'expired'          // Timed out without confirmation
  | 'conflict';        // Double-spend detected

export type TransactionType = 'send' | 'receive' | 'request';
export type TransferMethod = 'bluetooth' | 'qr' | 'p2p' | 'online';

export interface OfflineTransaction {
  id: string;                      // Local UUID
  stellarTxHash?: string;          // Set after submission
  type: TransactionType;
  status: TransactionStatus;
  transferMethod: TransferMethod;

  senderPublicKey: string;
  receiverPublicKey: string;
  amount: string;
  asset: string;                   // 'XLM' or asset code
  assetIssuer?: string;
  memo?: string;

  // Stellar transaction envelope (XDR)
  signedXDR?: string;
  sequenceNumber?: string;

  // Timestamps
  createdAt: number;
  signedAt?: number;
  submittedAt?: number;
  confirmedAt?: number;
  expiresAt: number;               // Transaction validity window

  // Offline metadata
  deviceId: string;
  nonce: string;                   // Replay protection
  retryCount: number;
  lastRetryAt?: number;
  errorMessage?: string;

  // Trust / verification
  senderDeviceSignature?: string;  // Device identity signature
  replayToken: string;             // One-time token to prevent replays
}

// ─── Payment Request ──────────────────────────────────────────────────────────
export interface PaymentRequest {
  id: string;
  requestorPublicKey: string;
  amount: string;
  asset: string;
  memo?: string;
  expiresAt: number;
  qrData?: string;
  createdAt: number;
}

// ─── Sync Queue ───────────────────────────────────────────────────────────────
export interface SyncQueueItem {
  id: string;
  transactionId: string;
  priority: number;               // Higher = synced first
  addedAt: number;
  attempts: number;
  nextRetryAt: number;
}

// ─── Merchant ─────────────────────────────────────────────────────────────────
export interface MerchantProfile {
  id: string;
  name: string;
  publicKey: string;
  category: string;
  trustScore: number;             // 0–100
  totalTransactions: number;
  totalVolume: string;
  createdAt: number;
  isVerified: boolean;
}

// ─── Device Identity ──────────────────────────────────────────────────────────
export interface DeviceIdentity {
  deviceId: string;               // Random UUID, stored locally
  publicKey: string;              // Ed25519 device key for signing
  encryptedPrivateKey: string;
  createdAt: number;
  fingerprint: string;            // SHA-256 of device attributes
}

// ─── Settings ─────────────────────────────────────────────────────────────────
export interface AppSettings {
  network: 'testnet' | 'mainnet';
  autoSync: boolean;
  offlineSpendingLimit: string;   // Max XLM per offline tx
  dailyOfflineLimit: string;      // Max XLM per day offline
  requireBiometrics: boolean;
  encryptionVersion: number;
  currency: string;               // Fiat display currency
  language: string;
  merchantMode: boolean;
}

// ─── Connectivity ─────────────────────────────────────────────────────────────
export interface ConnectivityState {
  isOnline: boolean;
  lastOnlineAt: number | null;
  stellarHorizonReachable: boolean;
  pendingSyncCount: number;
}

// ─── API Responses ────────────────────────────────────────────────────────────
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
}

export interface SyncResult {
  synced: number;
  failed: number;
  conflicts: number;
  transactions: Array<{ id: string; status: TransactionStatus; hash?: string }>;
}

// ─── BLE Transfer ────────────────────────────────────────────────────────────
export interface BLEPayload {
  type: 'payment_request' | 'signed_payment' | 'ack';
  version: string;
  payload: string;                // JSON-encoded + base64
  checksum: string;               // SHA-256 integrity check
  timestamp: number;
}

// ─── QR Payload ──────────────────────────────────────────────────────────────
export interface QRPayload {
  v: number;                      // Version
  t: 'req' | 'pay';               // Type
  pk: string;                     // Public key
  amt?: string;                   // Amount
  ast?: string;                   // Asset
  memo?: string;
  exp?: number;                   // Expires at
  nonce: string;
  sig?: string;                   // Signed XDR (for pay type)
}
