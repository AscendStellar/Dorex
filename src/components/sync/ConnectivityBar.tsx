'use client';
import { useDorexStore } from '@/store/dorex';
import { Wifi, WifiOff, RefreshCw, CheckCircle } from 'lucide-react';
import { getSyncEngine } from '@/lib/offline/sync';

export default function ConnectivityBar() {
  const { connectivity, isSyncing, setSyncing, pendingCount } = useDorexStore();
  const { isOnline, stellarHorizonReachable } = connectivity;

  const handleSync = async () => {
    if (!isOnline || isSyncing) return;
    setSyncing(true);
    await getSyncEngine().triggerSync();
    setSyncing(false);
  };

  if (isOnline && pendingCount === 0 && !isSyncing) return null;

  return (
    <div
      className={`mx-4 mb-3 px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-medium transition-all ${
        !isOnline
          ? 'bg-dorex-amber/10 border border-dorex-amber/20 text-dorex-amber'
          : isSyncing
          ? 'bg-dorex-blue/10 border border-dorex-blue/20 text-dorex-blue'
          : pendingCount > 0
          ? 'bg-dorex-accent/10 border border-dorex-accent/20 text-dorex-accent'
          : 'bg-dorex-card border border-dorex-border text-dorex-text-dim'
      }`}
    >
      {!isOnline ? (
        <>
          <WifiOff size={13} />
          <span className="flex-1">Offline mode — transactions will sync when connected</span>
        </>
      ) : isSyncing ? (
        <>
          <RefreshCw size={13} className="animate-spin" />
          <span className="flex-1">Syncing transactions to Stellar...</span>
        </>
      ) : pendingCount > 0 ? (
        <>
          <Wifi size={13} />
          <span className="flex-1">{pendingCount} transaction{pendingCount > 1 ? 's' : ''} pending sync</span>
          <button
            onClick={handleSync}
            className="px-2 py-0.5 rounded-full bg-dorex-accent/20 text-dorex-accent text-xs font-semibold"
          >
            Sync now
          </button>
        </>
      ) : (
        <>
          <CheckCircle size={13} />
          <span>All synced</span>
        </>
      )}
    </div>
  );
}
