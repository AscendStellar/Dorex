'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDorexStore } from '@/store/dorex';
import { createPaymentRequest } from '@/lib/offline/transactions';
import { generatePaymentRequestQR, generateAddressQR } from '@/lib/qr/qrcode';
import { ChevronLeft, Copy, CheckCircle, Share2 } from 'lucide-react';

export default function ReceivePage() {
  const router = useRouter();
  const { activeWallet } = useDorexStore();

  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [qrDataURL, setQrDataURL] = useState<string | null>(null);
  const [mode, setMode] = useState<'address' | 'amount'>('address');
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  // Generate plain address QR on load
  useEffect(() => {
    if (activeWallet) {
      generateAddressQR(activeWallet.publicKey).then(setQrDataURL);
    }
  }, [activeWallet]);

  const handleGenerateRequest = async () => {
    if (!activeWallet) return;
    setIsGenerating(true);
    try {
      const request = await createPaymentRequest(activeWallet.id, amount || '0', 'XLM', memo || undefined);
      const qr = await generatePaymentRequestQR(request);
      setQrDataURL(qr);
      setMode('amount');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = () => {
    if (!activeWallet) return;
    navigator.clipboard.writeText(activeWallet.publicKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = () => {
    if (!activeWallet) return;
    if (navigator.share) {
      navigator.share({
        title: 'My Dorex Wallet',
        text: `Send XLM to my Dorex wallet: ${activeWallet.publicKey}`,
      });
    }
  };

  return (
    <div className="min-h-screen bg-dorex-bg flex flex-col">
      <header className="flex items-center gap-3 px-4 pt-12 pb-6">
        <button
          onClick={() => router.back()}
          className="w-9 h-9 rounded-full bg-dorex-card border border-dorex-border flex items-center justify-center"
        >
          <ChevronLeft size={18} className="text-dorex-text" />
        </button>
        <h1 className="text-xl font-display font-bold text-dorex-text">Receive Payment</h1>
      </header>

      <div className="flex-1 px-4 pb-32 animate-fade-in">
        {/* Mode toggle */}
        <div className="flex rounded-xl overflow-hidden border border-dorex-border mb-6">
          {(['address', 'amount'] as const).map((m) => (
            <button
              key={m}
              onClick={() => {
                setMode(m);
                if (m === 'address' && activeWallet) {
                  generateAddressQR(activeWallet.publicKey).then(setQrDataURL);
                }
              }}
              className={`flex-1 py-3 text-sm font-semibold capitalize transition-all ${
                mode === m ? 'bg-dorex-accent text-dorex-bg' : 'bg-dorex-card text-dorex-text-dim'
              }`}
            >
              {m === 'address' ? 'My Address' : 'Request Amount'}
            </button>
          ))}
        </div>

        {/* QR code display */}
        {qrDataURL && (
          <div className="flex justify-center mb-6">
            <div className="qr-wrapper">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrDataURL} alt="QR Code" width={280} height={280} className="rounded-lg" />
            </div>
          </div>
        )}

        {/* Address display */}
        {activeWallet && (
          <div className="p-4 rounded-2xl card-glass border border-dorex-border mb-4">
            <p className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2">
              Your Public Key
            </p>
            <p className="text-xs font-mono text-dorex-text break-all leading-relaxed">
              {activeWallet.publicKey}
            </p>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex gap-3 mb-6">
          <button
            onClick={handleCopy}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-dorex-card border border-dorex-border text-sm font-semibold text-dorex-text transition-all"
          >
            {copied ? <CheckCircle size={16} className="text-dorex-accent" /> : <Copy size={16} />}
            {copied ? 'Copied!' : 'Copy'}
          </button>
          <button
            onClick={handleShare}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-dorex-card border border-dorex-border text-sm font-semibold text-dorex-text transition-all"
          >
            <Share2 size={16} />
            Share
          </button>
        </div>

        {/* Amount request form */}
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2 block">
              Request Amount (optional)
            </label>
            <div className="relative">
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                inputMode="decimal"
                className="w-full bg-dorex-card border border-dorex-border rounded-xl px-4 py-3.5 text-dorex-text text-xl font-mono font-bold placeholder-dorex-muted"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-dorex-text-dim text-sm font-semibold">
                XLM
              </span>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2 block">
              Memo (optional)
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="What's this for?"
              maxLength={28}
              className="w-full bg-dorex-card border border-dorex-border rounded-xl px-4 py-3.5 text-dorex-text placeholder-dorex-muted"
            />
          </div>
          {(amount || memo) && (
            <button
              onClick={handleGenerateRequest}
              disabled={isGenerating}
              className="btn-accent w-full py-4 rounded-2xl bg-dorex-accent text-dorex-bg font-bold text-base disabled:opacity-40 transition-all"
            >
              {isGenerating ? 'Generating...' : 'Generate Payment QR'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
