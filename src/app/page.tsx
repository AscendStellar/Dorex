'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isPinSet } from '@/lib/offline/wallet';
import { WalletDB } from '@/lib/offline/database';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    (async () => {
      try {
        const pinExists = await isPinSet();
        if (!pinExists) { router.replace('/onboard'); return; }
        const wallets = await WalletDB.getAll();
        if (wallets.length === 0) { router.replace('/onboard'); return; }
        router.replace('/dashboard');
      } catch {
        router.replace('/onboard');
      }
    })();
  }, [router]);

  return (
    <div className="min-h-screen bg-dorex-bg flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-dorex-accent/20 border border-dorex-accent/30 flex items-center justify-center">
          <span className="text-2xl font-display font-black text-dorex-accent">D</span>
        </div>
        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full bg-dorex-accent/40 animate-pulse"
              style={{ animationDelay: `${i * 150}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
