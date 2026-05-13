/**
 * Dorex Smart Sync Engine
 * Detects connectivity and submits queued transactions to Stellar
 */
import { submitTransaction, checkHorizonConnectivity } from '@/lib/stellar/sdk';
import { TransactionDB, SyncQueueDB, WalletDB, SettingsDB } from '@/lib/offline/database';
import { refreshWalletBalance } from '@/lib/offline/wallet';
import type { SyncResult, OfflineTransaction } from '@/types';

const MAX_RETRIES = 5;
const RETRY_DELAYS = [5_000, 15_000, 60_000, 300_000, 900_000]; // 5s, 15s, 1m, 5m, 15m

export class SyncEngine {
  private isSyncing = false;
  private syncListeners: Array<(result: SyncResult) => void> = [];
  private connectivityListeners: Array<(online: boolean) => void> = [];
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private network: 'testnet' | 'mainnet' = 'testnet';

  constructor() {
    this.init();
  }

  private async init() {
    // Load network preference
    const network = await SettingsDB.get<'testnet' | 'mainnet'>('network');
    this.network = network ?? 'testnet';

    // Listen for online/offline events
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline.bind(this));
      window.addEventListener('offline', this.handleOffline.bind(this));
    }

    // Poll every 30 seconds when visible
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.startPolling();
        } else {
          this.stopPolling();
        }
      });
    }

    this.startPolling();
  }

  // ─── Connectivity Handlers ───────────────────────────────────────────────
  private async handleOnline() {
    this.notifyConnectivity(true);
    const horizonOk = await checkHorizonConnectivity(this.network);
    if (horizonOk) {
      this.triggerSync();
    }
  }

  private handleOffline() {
    this.notifyConnectivity(false);
    this.stopPolling();
  }

  private startPolling() {
    if (this.pollInterval) return;
    this.pollInterval = setInterval(async () => {
      if (navigator.onLine) {
        const count = await SyncQueueDB.count();
        if (count > 0) {
          this.triggerSync();
        }
      }
    }, 30_000);
  }

  private stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  // ─── Sync Trigger ────────────────────────────────────────────────────────
  async triggerSync(): Promise<SyncResult> {
    if (this.isSyncing) {
      return { synced: 0, failed: 0, conflicts: 0, transactions: [] };
    }

    this.isSyncing = true;
    const result: SyncResult = { synced: 0, failed: 0, conflicts: 0, transactions: [] };

    try {
      // Check connectivity
      if (!navigator.onLine) {
        return result;
      }

      const horizonOk = await checkHorizonConnectivity(this.network);
      if (!horizonOk) {
        return result;
      }

      // Get queue items
      const queueItems = await SyncQueueDB.getNext(20);

      for (const item of queueItems) {
        const tx = await TransactionDB.getById(item.transactionId);
        if (!tx) {
          await SyncQueueDB.remove(item.id);
          continue;
        }

        const txResult = await this.submitSingleTransaction(tx, item);
        result.transactions.push(txResult);

        if (txResult.status === 'confirmed') {
          result.synced++;
        } else if (txResult.status === 'conflict') {
          result.conflicts++;
        } else if (txResult.status === 'failed') {
          result.failed++;
        }
      }

      // Refresh wallet balances after sync
      if (result.synced > 0) {
        await this.refreshAllBalances();
      }

      // Notify listeners
      this.syncListeners.forEach((l) => l(result));
    } finally {
      this.isSyncing = false;
    }

    return result;
  }

  // ─── Single Transaction Submission ───────────────────────────────────────
  private async submitSingleTransaction(
    tx: OfflineTransaction,
    queueItem: { id: string; attempts: number }
  ): Promise<{ id: string; status: OfflineTransaction['status']; hash?: string }> {
    if (!tx.signedXDR) {
      await TransactionDB.updateStatus(tx.id, 'failed', { errorMessage: 'No signed XDR' });
      await SyncQueueDB.remove(queueItem.id);
      return { id: tx.id, status: 'failed' };
    }

    // Check if transaction has expired
    if (tx.expiresAt < Date.now()) {
      await TransactionDB.updateStatus(tx.id, 'expired');
      await SyncQueueDB.remove(queueItem.id);
      return { id: tx.id, status: 'expired' };
    }

    await TransactionDB.updateStatus(tx.id, 'pending_sync', { submittedAt: Date.now() });

    const result = await submitTransaction(tx.signedXDR, this.network);

    if (result.success && result.hash) {
      await TransactionDB.updateStatus(tx.id, 'confirmed', {
        stellarTxHash: result.hash,
        confirmedAt: Date.now(),
      });
      await SyncQueueDB.remove(queueItem.id);
      return { id: tx.id, status: 'confirmed', hash: result.hash };
    }

    // Handle specific error codes
    const errorCode = result.errorCode;

    if (errorCode === 'tx_bad_seq') {
      // Sequence number mismatch — likely a conflict
      await TransactionDB.updateStatus(tx.id, 'conflict', { errorMessage: result.error });
      await SyncQueueDB.remove(queueItem.id);
      return { id: tx.id, status: 'conflict' };
    }

    if (errorCode === 'tx_insufficient_balance') {
      await TransactionDB.updateStatus(tx.id, 'failed', { errorMessage: 'Insufficient balance' });
      await SyncQueueDB.remove(queueItem.id);
      return { id: tx.id, status: 'failed' };
    }

    // Retry with backoff
    const attempts = queueItem.attempts + 1;
    if (attempts >= MAX_RETRIES) {
      await TransactionDB.updateStatus(tx.id, 'failed', {
        errorMessage: `Max retries reached: ${result.error}`,
        retryCount: attempts,
      });
      await SyncQueueDB.remove(queueItem.id);
      return { id: tx.id, status: 'failed' };
    }

    const delay = RETRY_DELAYS[Math.min(attempts - 1, RETRY_DELAYS.length - 1)];
    const nextRetryAt = Date.now() + delay;

    await SyncQueueDB.updateRetry(queueItem.id, nextRetryAt, attempts);
    await TransactionDB.updateStatus(tx.id, 'pending_sync', {
      retryCount: attempts,
      lastRetryAt: Date.now(),
      errorMessage: result.error,
    });

    return { id: tx.id, status: 'pending_sync' };
  }

  // ─── Balance Refresh ──────────────────────────────────────────────────────
  private async refreshAllBalances(): Promise<void> {
    const wallets = await WalletDB.getAll();
    await Promise.allSettled(wallets.map((w) => refreshWalletBalance(w.id)));
  }

  // ─── Pending Count ────────────────────────────────────────────────────────
  async getPendingCount(): Promise<number> {
    return SyncQueueDB.count();
  }

  // ─── Event Listeners ──────────────────────────────────────────────────────
  onSync(listener: (result: SyncResult) => void): () => void {
    this.syncListeners.push(listener);
    return () => {
      this.syncListeners = this.syncListeners.filter((l) => l !== listener);
    };
  }

  onConnectivityChange(listener: (online: boolean) => void): () => void {
    this.connectivityListeners.push(listener);
    return () => {
      this.connectivityListeners = this.connectivityListeners.filter((l) => l !== listener);
    };
  }

  private notifyConnectivity(online: boolean) {
    this.connectivityListeners.forEach((l) => l(online));
  }

  destroy() {
    this.stopPolling();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline.bind(this));
      window.removeEventListener('offline', this.handleOffline.bind(this));
    }
  }
}

// Singleton instance
let syncEngineInstance: SyncEngine | null = null;

export function getSyncEngine(): SyncEngine {
  if (!syncEngineInstance) {
    syncEngineInstance = new SyncEngine();
  }
  return syncEngineInstance;
}
