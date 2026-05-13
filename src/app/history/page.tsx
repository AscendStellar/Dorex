'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDorexStore } from '@/store/dorex';
import { TransactionDB } from '@/lib/offline/database';
import TransactionList from '@/components/payment/TransactionList';
import { ChevronLeft, Filter } from 'lucide-react';
import type { OfflineTransaction } from '@/types';

type FilterType = 'all' | 'pending' | 'confirmed' | 'failed';

export default function HistoryPage() {
  const router = useRouter();
  const { activeWallet } = useDorexStore();
  const [transactions, setTransactions] = useState<OfflineTransaction[]>([]);
  const [filter, setFilter] = useState<FilterType>('all');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (activeWallet) {
      TransactionDB.getByWallet(activeWallet.publicKey)
        .then(setTransactions)
        .finally(() => setIsLoading(false));
    }
  }, [activeWallet]);

  const filtered = transactions.filter((t) => {
    if (filter === 'all') return true;
    if (filter === 'pending') return t.status === 'pending_local' || t.status === 'pending_sync';
    if (filter === 'confirmed') return t.status === 'confirmed';
    if (filter === 'failed') return t.status === 'failed' || t.status === 'expired' || t.status === 'conflict';
    return true;
  });

  const filters: { key: FilterType; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'confirmed', label: 'Confirmed' },
    { key: 'failed', label: 'Failed' },
  ];

  return (
    <div className="min-h-screen bg-dorex-bg flex flex-col">
      <header className="flex items-center gap-3 px-4 pt-12 pb-4">
        <button
          onClick={() => router.back()}
          className="w-9 h-9 rounded-full bg-dorex-card border border-dorex-border flex items-center justify-center"
        >
          <ChevronLeft size={18} className="text-dorex-text" />
        </button>
        <h1 className="text-xl font-display font-bold text-dorex-text flex-1">History</h1>
        <Filter size={16} className="text-dorex-text-dim" />
      </header>

      {/* Filter tabs */}
      <div className="flex gap-2 px-4 pb-4 overflow-x-auto scrollbar-none">
        {filters.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              filter === f.key
                ? 'bg-dorex-accent text-dorex-bg'
                : 'bg-dorex-card border border-dorex-border text-dorex-text-dim'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="flex-1 px-4 pb-8">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 bg-dorex-card rounded-xl shimmer" />
            ))}
          </div>
        ) : (
          <TransactionList
            transactions={filtered}
            walletPublicKey={activeWallet?.publicKey}
            showAll
          />
        )}
      </div>
    </div>
  );
}
