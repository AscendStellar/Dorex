'use client';
import { useRouter } from 'next/navigation';
import { useDorexStore } from '@/store/dorex';
import { Store, QrCode } from 'lucide-react';

export default function MerchantBanner() {
  const router = useRouter();
  const { pendingCount } = useDorexStore();

  return (
    <div
      className="rounded-2xl p-4 flex items-center gap-4"
      style={{
        background: 'linear-gradient(135deg, rgba(245,158,11,0.1) 0%, rgba(245,158,11,0.05) 100%)',
        border: '1px solid rgba(245,158,11,0.25)',
      }}
    >
      <div className="w-10 h-10 rounded-full bg-dorex-amber/20 flex items-center justify-center flex-shrink-0">
        <Store size={18} className="text-dorex-amber" />
      </div>
      <div className="flex-1">
        <p className="text-sm font-bold text-dorex-amber">Merchant Mode Active</p>
        <p className="text-xs text-dorex-text-dim mt-0.5">
          {pendingCount > 0 ? `${pendingCount} payments pending sync` : 'Ready to accept payments'}
        </p>
      </div>
      <button
        onClick={() => router.push('/merchant')}
        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-dorex-amber/20 text-dorex-amber text-xs font-semibold"
      >
        <QrCode size={13} />
        Accept
      </button>
    </div>
  );
}
