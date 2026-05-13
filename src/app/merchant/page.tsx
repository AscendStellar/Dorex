'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDorexStore } from '@/store/dorex';
import { createPaymentRequest } from '@/lib/offline/transactions';
import { generatePaymentRequestQR } from '@/lib/qr/qrcode';
import { TransactionDB } from '@/lib/offline/database';
import { ChevronLeft, Store, RefreshCw, CheckCircle, Clock, XCircle } from 'lucide-react';
import type { OfflineTransaction } from '@/types';

export default function MerchantPage() {
  const router = useRouter();
  const { activeWallet, isMerchantMode, toggleMerchantMode } = useDorexStore();

  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [qrDataURL, setQrDataURL] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [recentTxs, setRecentTxs] = useState<OfflineTransaction[]>([]);

  useEffect(() => {
    if (activeWallet) {
      TransactionDB.getByWallet(activeWallet.publicKey).then((txs) =>
        setRecentTxs(txs.filter((t) => t.type === 'receive').slice(0, 5))
      );
    }
  }, [activeWallet]);

  const handleGenerate = async () => {
    if (!activeWallet || !amount) return;
    setIsGenerating(true);
    try {
      const request = await createPaymentRequest(activeWallet.id, amount, 'XLM', memo || undefined);
      const qr = await generatePaymentRequestQR(request);
      setQrDataURL(qr);
    } finally {
      setIsGenerating(false);
    }
  };

  const getStatusIcon = (status: OfflineTransaction['status']) => {
    if (status === 'confirmed') return <CheckCircle size={14} className="text-dorex-accent" />;
    if (status === 'pending_local' || status === 'pending_sync') return <Clock size={14} className="text-dorex-amber" />;
    return <XCircle size={14} className="text-red-400" />;
  };

  return (
    <div className="min-h-screen bg-dorex-bg flex flex-col">
      <header className="flex items-center gap-3 px-4 pt-12 pb-6">
        <button onClick={() => router.back()} className="w-9 h-9 rounded-full bg-dorex-card border border-dorex-border flex items-center justify-center">
          <ChevronLeft size={18} className="text-dorex-text" />
        </button>
        <h1 className="text-xl font-display font-bold text-dorex-text flex-1">Merchant Mode</h1>
        <button
          onClick={toggleMerchantMode}
          className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
            isMerchantMode
              ? 'bg-dorex-amber text-dorex-bg'
              : 'bg-dorex-card border border-dorex-border text-dorex-text-dim'
          }`}
        >
          {isMerchantMode ? 'ACTIVE' : 'OFF'}
        </button>
      </header>

      <div className="flex-1 px-4 pb-32 space-y-5 animate-fade-in">
        {/* Enable merchant mode banner */}
        {!isMerchantMode && (
          <div className="p-5 rounded-2xl bg-dorex-amber/10 border border-dorex-amber/20 text-center">
            <Store size={32} className="text-dorex-amber mx-auto mb-3" />
            <p className="text-sm font-semibold text-dorex-text mb-1">Merchant Mode Disabled</p>
            <p className="text-xs text-dorex-text-dim mb-4">Enable to accept offline payments and display QR codes to customers.</p>
            <button onClick={toggleMerchantMode} className="px-6 py-2.5 rounded-full bg-dorex-amber text-dorex-bg font-bold text-sm">
              Enable Merchant Mode
            </button>
          </div>
        )}

        {/* Payment generator */}
        <div className="p-4 rounded-2xl card-glass border border-dorex-border">
          <h2 className="text-sm font-semibold text-dorex-text-dim uppercase tracking-wide mb-3">
            Accept Payment
          </h2>
          <div className="space-y-3">
            <div className="relative">
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                inputMode="decimal"
                className="w-full bg-dorex-bg border border-dorex-border rounded-xl px-4 py-3.5 text-dorex-text text-2xl font-mono font-bold placeholder-dorex-muted"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-dorex-text-dim text-sm font-semibold">XLM</span>
            </div>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="Item / description"
              className="w-full bg-dorex-bg border border-dorex-border rounded-xl px-4 py-3 text-dorex-text text-sm placeholder-dorex-muted"
            />
            <button
              onClick={handleGenerate}
              disabled={isGenerating || !amount}
              className="btn-accent w-full py-3.5 rounded-xl bg-dorex-accent text-dorex-bg font-bold text-sm disabled:opacity-40 transition-all"
            >
              {isGenerating ? 'Generating...' : 'Generate Payment QR'}
            </button>
          </div>
        </div>

        {/* QR display */}
        {qrDataURL && (
          <div className="flex flex-col items-center p-5 rounded-2xl card-glass border border-dorex-accent/30 animate-slide-up">
            <p className="text-xs font-semibold text-dorex-accent uppercase tracking-wide mb-4">
              Scan to Pay — {amount} XLM
            </p>
            <div className="qr-wrapper mb-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrDataURL} alt="Payment QR" width={240} height={240} className="rounded-lg" />
            </div>
            {memo && <p className="text-xs text-dorex-text-dim mt-2">{memo}</p>}
            <button
              onClick={() => { setQrDataURL(null); setAmount(''); setMemo(''); }}
              className="mt-4 flex items-center gap-1.5 text-xs text-dorex-text-dim"
            >
              <RefreshCw size={12} />
              Clear & New
            </button>
          </div>
        )}

        {/* Recent incoming payments */}
        {recentTxs.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-dorex-text-dim uppercase tracking-wide mb-3">
              Recent Receipts
            </h2>
            <div className="space-y-2">
              {recentTxs.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between p-3.5 rounded-xl bg-dorex-card border border-dorex-border">
                  <div className="flex items-center gap-2">
                    {getStatusIcon(tx.status)}
                    <div>
                      <p className="text-sm font-semibold text-dorex-text">+{tx.amount} XLM</p>
                      <p className="text-xs text-dorex-text-dim font-mono">{tx.senderPublicKey.substring(0, 12)}...</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-dorex-text-dim capitalize">{tx.status.replace('_', ' ')}</p>
                    <p className="text-xs text-dorex-muted">{new Date(tx.createdAt).toLocaleTimeString()}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
