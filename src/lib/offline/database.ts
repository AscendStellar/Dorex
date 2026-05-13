/**
 * Dorex IndexedDB Schema
 * All offline data is stored here, encrypted where sensitive.
 */
import { openDB, DBSchema, IDBPDatabase } from 'idb';
import type {
  DorexWallet,
  OfflineTransaction,
  SyncQueueItem,
  PaymentRequest,
  MerchantProfile,
  DeviceIdentity,
  AppSettings,
} from '@/types';

const DB_NAME = 'dorex_db';
const DB_VERSION = 1;

interface DorexDB extends DBSchema {
  wallets: {
    key: string;
    value: DorexWallet;
    indexes: { 'by-network': string; 'by-active': number };
  };
  transactions: {
    key: string;
    value: OfflineTransaction;
    indexes: {
      'by-status': string;
      'by-sender': string;
      'by-receiver': string;
      'by-created': number;
      'by-nonce': string;
    };
  };
  sync_queue: {
    key: string;
    value: SyncQueueItem;
    indexes: { 'by-priority': number; 'by-next-retry': number };
  };
  payment_requests: {
    key: string;
    value: PaymentRequest;
    indexes: { 'by-requestor': string; 'by-expires': number };
  };
  merchants: {
    key: string;
    value: MerchantProfile;
    indexes: { 'by-trust': number };
  };
  device_identity: {
    key: string;
    value: DeviceIdentity;
  };
  settings: {
    key: string;
    value: { key: string; value: unknown };
  };
  replay_tokens: {
    key: string;
    value: { token: string; usedAt: number; txId: string };
  };
}

let dbInstance: IDBPDatabase<DorexDB> | null = null;

export async function getDB(): Promise<IDBPDatabase<DorexDB>> {
  if (dbInstance) return dbInstance;

  dbInstance = await openDB<DorexDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      // Wallets
      const walletStore = db.createObjectStore('wallets', { keyPath: 'id' });
      walletStore.createIndex('by-network', 'network');
      walletStore.createIndex('by-active', 'isActive');

      // Transactions
      const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
      txStore.createIndex('by-status', 'status');
      txStore.createIndex('by-sender', 'senderPublicKey');
      txStore.createIndex('by-receiver', 'receiverPublicKey');
      txStore.createIndex('by-created', 'createdAt');
      txStore.createIndex('by-nonce', 'nonce', { unique: true });

      // Sync Queue
      const syncStore = db.createObjectStore('sync_queue', { keyPath: 'id' });
      syncStore.createIndex('by-priority', 'priority');
      syncStore.createIndex('by-next-retry', 'nextRetryAt');

      // Payment Requests
      const reqStore = db.createObjectStore('payment_requests', { keyPath: 'id' });
      reqStore.createIndex('by-requestor', 'requestorPublicKey');
      reqStore.createIndex('by-expires', 'expiresAt');

      // Merchants
      const merchantStore = db.createObjectStore('merchants', { keyPath: 'id' });
      merchantStore.createIndex('by-trust', 'trustScore');

      // Device Identity
      db.createObjectStore('device_identity', { keyPath: 'deviceId' });

      // Settings (key-value)
      db.createObjectStore('settings', { keyPath: 'key' });

      // Replay tokens (prevent double-spend)
      db.createObjectStore('replay_tokens', { keyPath: 'token' });
    },
  });

  return dbInstance;
}

// ─── Wallet Operations ────────────────────────────────────────────────────────
export const WalletDB = {
  async save(wallet: DorexWallet): Promise<void> {
    const db = await getDB();
    await db.put('wallets', wallet);
  },

  async getAll(): Promise<DorexWallet[]> {
    const db = await getDB();
    return db.getAll('wallets');
  },

  async getById(id: string): Promise<DorexWallet | undefined> {
    const db = await getDB();
    return db.get('wallets', id);
  },

  async getActive(): Promise<DorexWallet | undefined> {
    const db = await getDB();
    const all = await db.getAll('wallets');
    return all.find((w) => w.isActive);
  },

  async setActive(id: string): Promise<void> {
    const db = await getDB();
    const all = await db.getAll('wallets');
    const tx = db.transaction('wallets', 'readwrite');
    for (const wallet of all) {
      wallet.isActive = wallet.id === id;
      await tx.store.put(wallet);
    }
    await tx.done;
  },

  async delete(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('wallets', id);
  },

  async updateBalance(id: string, balance: string): Promise<void> {
    const db = await getDB();
    const wallet = await db.get('wallets', id);
    if (wallet) {
      wallet.balance = balance;
      wallet.lastSynced = Date.now();
      await db.put('wallets', wallet);
    }
  },
};

// ─── Transaction Operations ───────────────────────────────────────────────────
export const TransactionDB = {
  async save(tx: OfflineTransaction): Promise<void> {
    const db = await getDB();
    await db.put('transactions', tx);
  },

  async getById(id: string): Promise<OfflineTransaction | undefined> {
    const db = await getDB();
    return db.get('transactions', id);
  },

  async getByStatus(status: OfflineTransaction['status']): Promise<OfflineTransaction[]> {
    const db = await getDB();
    return db.getAllFromIndex('transactions', 'by-status', status);
  },

  async getByWallet(publicKey: string): Promise<OfflineTransaction[]> {
    const db = await getDB();
    const sent = await db.getAllFromIndex('transactions', 'by-sender', publicKey);
    const received = await db.getAllFromIndex('transactions', 'by-receiver', publicKey);
    const combined = [...sent, ...received];
    // Deduplicate
    const seen = new Set<string>();
    return combined
      .filter((t) => { const dup = seen.has(t.id); seen.add(t.id); return !dup; })
      .sort((a, b) => b.createdAt - a.createdAt);
  },

  async getPending(): Promise<OfflineTransaction[]> {
    const db = await getDB();
    const local = await db.getAllFromIndex('transactions', 'by-status', 'pending_local');
    const sync = await db.getAllFromIndex('transactions', 'by-status', 'pending_sync');
    return [...local, ...sync];
  },

  async updateStatus(
    id: string,
    status: OfflineTransaction['status'],
    extra?: Partial<OfflineTransaction>
  ): Promise<void> {
    const db = await getDB();
    const tx = await db.get('transactions', id);
    if (tx) {
      Object.assign(tx, { status, ...extra });
      await db.put('transactions', tx);
    }
  },

  async checkNonceExists(nonce: string): Promise<boolean> {
    const db = await getDB();
    const result = await db.getFromIndex('transactions', 'by-nonce', nonce);
    return !!result;
  },

  async getAll(): Promise<OfflineTransaction[]> {
    const db = await getDB();
    const all = await db.getAll('transactions');
    return all.sort((a, b) => b.createdAt - a.createdAt);
  },
};

// ─── Sync Queue Operations ────────────────────────────────────────────────────
export const SyncQueueDB = {
  async enqueue(item: SyncQueueItem): Promise<void> {
    const db = await getDB();
    await db.put('sync_queue', item);
  },

  async getNext(limit = 10): Promise<SyncQueueItem[]> {
    const db = await getDB();
    const now = Date.now();
    const all = await db.getAll('sync_queue');
    return all
      .filter((i) => i.nextRetryAt <= now)
      .sort((a, b) => b.priority - a.priority)
      .slice(0, limit);
  },

  async remove(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('sync_queue', id);
  },

  async count(): Promise<number> {
    const db = await getDB();
    return db.count('sync_queue');
  },

  async updateRetry(id: string, nextRetryAt: number, attempts: number): Promise<void> {
    const db = await getDB();
    const item = await db.get('sync_queue', id);
    if (item) {
      item.attempts = attempts;
      item.nextRetryAt = nextRetryAt;
      await db.put('sync_queue', item);
    }
  },
};

// ─── Replay Token Operations (Double-spend prevention) ───────────────────────
export const ReplayTokenDB = {
  async markUsed(token: string, txId: string): Promise<boolean> {
    const db = await getDB();
    const existing = await db.get('replay_tokens', token);
    if (existing) return false; // Token already used — reject
    await db.put('replay_tokens', { token, usedAt: Date.now(), txId });
    return true;
  },

  async isUsed(token: string): Promise<boolean> {
    const db = await getDB();
    return !!(await db.get('replay_tokens', token));
  },

  // Clean up tokens older than 30 days
  async cleanup(): Promise<void> {
    const db = await getDB();
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const all = await db.getAll('replay_tokens');
    for (const token of all) {
      if (token.usedAt < cutoff) {
        await db.delete('replay_tokens', token.token);
      }
    }
  },
};

// ─── Settings Operations ──────────────────────────────────────────────────────
export const SettingsDB = {
  async get<T>(key: string): Promise<T | undefined> {
    const db = await getDB();
    const record = await db.get('settings', key);
    return record?.value as T | undefined;
  },

  async set(key: string, value: unknown): Promise<void> {
    const db = await getDB();
    await db.put('settings', { key, value });
  },

  async getAll(): Promise<Record<string, unknown>> {
    const db = await getDB();
    const all = await db.getAll('settings');
    return Object.fromEntries(all.map((r) => [r.key, r.value]));
  },
};

// ─── Payment Request Operations ───────────────────────────────────────────────
export const PaymentRequestDB = {
  async save(req: PaymentRequest): Promise<void> {
    const db = await getDB();
    await db.put('payment_requests', req);
  },

  async getById(id: string): Promise<PaymentRequest | undefined> {
    const db = await getDB();
    return db.get('payment_requests', id);
  },

  async getByRequestor(publicKey: string): Promise<PaymentRequest[]> {
    const db = await getDB();
    return db.getAllFromIndex('payment_requests', 'by-requestor', publicKey);
  },

  async deleteExpired(): Promise<void> {
    const db = await getDB();
    const all = await db.getAll('payment_requests');
    const now = Date.now();
    for (const req of all) {
      if (req.expiresAt < now) {
        await db.delete('payment_requests', req.id);
      }
    }
  },
};
