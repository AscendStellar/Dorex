'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDorexStore } from '@/store/dorex';
import { WalletDB, TransactionDB, SyncQueueDB } from '@/lib/offline/database';
import { isPinSet } from '@/lib/offline/wallet';
import { getSyncEngine } from '@/lib/offline/sync';
import ConnectivityBar from '@/components/sync/ConnectivityBar';
import WalletCard from '@/components/wallet/WalletCard';
import TransactionList from '@/components/payment/TransactionList';
import QuickActions from '@/components/ui/QuickActions';
import MerchantBanner from '@/components/merchant/MerchantBanner';
import DorexLogo from '@/components/ui/DorexLogo';
import {
  RefreshCw,
  Settings,
  Zap,
} from 'lucide-react';

export default function DashboardPage() {
  const router = useRouter();
  const {
    activeWallet,
    setActiveWallet,
    setWallets,
    transactions,
    setTransactions,
    setPendingCount,
    pendingCount,
    connectivity,
    setConnectivity,
    isMerchantMode,
    isSyncing,
    setSyncing,
    setLastSyncAt,
    isAuthenticated,
  } = useDorexStore();

  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    initApp();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function initApp() {
    setIsLoading(true);
    try {
      // Check if onboarded
      const pinExists = await isPinSet();
      if (!pinExists) {
        router.replace('/onboard');
        return;
      }

      // Load wallets
      const wallets = await WalletDB.getAll();
      if (wallets.length === 0) {
        router.replace('/onboard');
        return;
      }

      setWallets(wallets);
      const active = wallets.find((w) => w.isActive) ?? wallets[0];
      setActiveWallet(active);

      // Load transactions
      const txs = await TransactionDB.getByWallet(active.publicKey);
      setTransactions(txs);

      // Load pending count
      const pending = await SyncQueueDB.count();
      setPendingCount(pending);

      // Check connectivity
      setConnectivity({ isOnline: navigator.onLine });

      // Set up sync engine listeners
      const engine = getSyncEngine();
      engine.onSync((result) => {
        if (result.synced > 0) {
          setLastSyncAt(Date.now());
          // Reload transactions
          TransactionDB.getByWallet(active.publicKey).then(setTransactions);
          SyncQueueDB.count().then(setPendingCount);
        }
        setSyncing(false);
      });

      engine.onConnectivityChange((online) => {
        setConnectivity({ isOnline: online, lastOnlineAt: online ? Date.now() : undefined });
      });

      window.addEventListener('online', () => setConnectivity({ isOnline: true }));
      window.addEventListener('offline', () => setConnectivity({ isOnline: false }));
    } finally {
      setIsLoading(false);
    }
  }

  const handleManualSync = async () => {
    if (!connectivity.isOnline || isSyncing) return;
    setSyncing(true);
    const engine = getSyncEngine();
    await engine.triggerSync();
  };

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="min-h-screen bg-dorex-bg flex flex-col">
      {/* Top bar */}
      <header className="flex items-center justify-between px-4 pt-12 pb-4">
        <DorexLogo />
        <div className="flex items-center gap-3">
          {pendingCount > 0 && (
            <button
              onClick={handleManualSync}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-dorex-accent/10 border border-dorex-accent/30 text-dorex-accent text-xs font-medium"
              disabled={isSyncing}
            >
              <RefreshCw size={12} className={isSyncing ? 'animate-spin' : ''} />
              {pendingCount} pending
            </button>
          )}
          {isMerchantMode && (
            <span className="px-2 py-1 rounded-full bg-dorex-amber/10 border border-dorex-amber/30 text-dorex-amber text-xs font-semibold">
              MERCHANT
            </span>
          )}
          <button
            onClick={() => router.push('/settings')}
            className="w-9 h-9 rounded-full bg-dorex-card border border-dorex-border flex items-center justify-center text-dorex-text-dim hover:text-dorex-text transition-colors"
          >
            <Settings size={16} />
          </button>
        </div>
      </header>

      {/* Connectivity bar */}
      <ConnectivityBar />

      {/* Main content */}
      <main className="flex-1 px-4 pb-32 space-y-4 animate-fade-in">
        {/* Merchant mode banner */}
        {isMerchantMode && <MerchantBanner />}

        {/* Wallet Card */}
        {activeWallet ? (
          <WalletCard wallet={activeWallet} />
        ) : (
          <EmptyWalletState onSetup={() => router.push('/onboard')} />
        )}

        {/* Quick Actions */}
        <QuickActions />

        {/* Transaction History */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-dorex-text-dim uppercase tracking-wider">
              Recent Transactions
            </h2>
            {transactions.length > 0 && (
              <button
                onClick={() => router.push('/history')}
                className="text-xs text-dorex-accent font-medium"
              >
                View all
              </button>
            )}
          </div>
          <TransactionList
            transactions={transactions.slice(0, 8)}
            walletPublicKey={activeWallet?.publicKey}
          />
        </section>
      </main>

      {/* Bottom navigation */}
      <BottomNav />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-dorex-bg px-4 pt-12 space-y-4 animate-pulse">
      <div className="flex justify-between items-center mb-6">
        <div className="h-6 w-24 bg-dorex-card rounded" />
        <div className="h-9 w-9 bg-dorex-card rounded-full" />
      </div>
      <div className="h-48 bg-dorex-card rounded-2xl shimmer" />
      <div className="h-20 bg-dorex-card rounded-2xl shimmer" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-16 bg-dorex-card rounded-xl shimmer" />
      ))}
    </div>
  );
}

function EmptyWalletState({ onSetup }: { onSetup: () => void }) {
  return (
    <div className="card-glass rounded-2xl p-8 text-center">
      <div className="w-16 h-16 rounded-full bg-dorex-accent/10 flex items-center justify-center mx-auto mb-4">
        <Zap size={28} className="text-dorex-accent" />
      </div>
      <h3 className="text-lg font-display font-bold text-dorex-text mb-2">No Wallet Yet</h3>
      <p className="text-sm text-dorex-text-dim mb-6">
        Create or import a Stellar wallet to start sending and receiving payments offline.
      </p>
      <button
        onClick={onSetup}
        className="btn-accent px-6 py-3 rounded-full bg-dorex-accent text-dorex-bg font-bold text-sm transition-all"
      >
        Set Up Wallet
      </button>
    </div>
  );
}

function BottomNav() {
  const router = useRouter();
  const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';

  const links = [
    { href: '/dashboard', icon: '⌂', label: 'Home' },
    { href: '/send', icon: '↑', label: 'Send' },
    { href: '/receive', icon: '↓', label: 'Receive' },
    { href: '/merchant', icon: '⊡', label: 'Merchant' },
    { href: '/history', icon: '≡', label: 'History' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-dorex-surface/95 backdrop-blur-xl border-t border-dorex-border safe-bottom">
      <div className="flex justify-around py-2">
        {links.map((link) => {
          const isActive = currentPath === link.href;
          return (
            <button
              key={link.href}
              onClick={() => router.push(link.href)}
              className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all ${
                isActive
                  ? 'text-dorex-accent'
                  : 'text-dorex-muted hover:text-dorex-text-dim'
              }`}
            >
              <span className="text-xl leading-none">{link.icon}</span>
              <span className="text-[10px] font-medium">{link.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
