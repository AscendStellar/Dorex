'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDorexStore } from '@/store/dorex';
import { createOfflineTransaction } from '@/lib/offline/transactions';
import { isValidPublicKey } from '@/lib/stellar/sdk';
import { QrCode, Bluetooth, Send, AlertTriangle, CheckCircle, X, ChevronLeft } from 'lucide-react';
import type { TransferMethod } from '@/types';

export default function SendPage() {
  const router = useRouter();
  const { activeWallet } = useDorexStore();

  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [pin, setPin] = useState('');
  const [method, setMethod] = useState<TransferMethod>('qr');
  const [step, setStep] = useState<'form' | 'pin' | 'confirm' | 'success' | 'error'>('form');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [txId, setTxId] = useState('');

  const handleFormSubmit = () => {
    setError('');
    if (!isValidPublicKey(recipient.trim())) {
      setError('Invalid Stellar public key');
      return;
    }
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) {
      setError('Enter a valid amount');
      return;
    }
    if (recipient === activeWallet?.publicKey) {
      setError('Cannot send to yourself');
      return;
    }
    setStep('pin');
  };

  const handleSend = async () => {
    if (!activeWallet || pin.length < 4) return;
    setIsLoading(true);
    setError('');
    try {
      const tx = await createOfflineTransaction({
        walletId: activeWallet.id,
        pin,
        receiverPublicKey: recipient.trim(),
        amount,
        memo: memo || undefined,
        transferMethod: method,
      });
      setTxId(tx.id);
      setStep('success');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Transaction failed');
      setStep('error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-dorex-bg flex flex-col">
      {/* Header */}
      <header className="flex items-center gap-3 px-4 pt-12 pb-6">
        <button
          onClick={() => step === 'form' ? router.back() : setStep('form')}
          className="w-9 h-9 rounded-full bg-dorex-card border border-dorex-border flex items-center justify-center"
        >
          <ChevronLeft size={18} className="text-dorex-text" />
        </button>
        <h1 className="text-xl font-display font-bold text-dorex-text">Send Payment</h1>
      </header>

      <div className="flex-1 px-4 pb-32">

        {/* ─── FORM STEP ─── */}
        {step === 'form' && (
          <div className="space-y-4 animate-slide-up">
            {/* Balance pill */}
            {activeWallet && (
              <div className="flex items-center justify-between p-3 rounded-xl bg-dorex-card border border-dorex-border">
                <span className="text-xs text-dorex-text-dim">Available balance</span>
                <span className="text-sm font-semibold font-mono text-dorex-accent">
                  {parseFloat(activeWallet.balance).toFixed(4)} XLM
                </span>
              </div>
            )}

            {/* Recipient */}
            <div>
              <label className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2 block">
                Recipient Address
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="G... Stellar public key"
                  className="w-full bg-dorex-card border border-dorex-border rounded-xl px-4 py-3.5 pr-12 text-dorex-text font-mono text-xs placeholder-dorex-muted"
                />
                <button
                  onClick={() => router.push('/scan?returnTo=send')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-dorex-accent"
                >
                  <QrCode size={18} />
                </button>
              </div>
            </div>

            {/* Amount */}
            <div>
              <label className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2 block">
                Amount (XLM)
              </label>
              <div className="relative">
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  inputMode="decimal"
                  className="w-full bg-dorex-card border border-dorex-border rounded-xl px-4 py-3.5 text-dorex-text text-2xl font-mono font-bold placeholder-dorex-muted"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-dorex-text-dim text-sm font-semibold">
                  XLM
                </span>
              </div>
              {activeWallet && amount && (
                <button
                  onClick={() => setAmount((parseFloat(activeWallet.balance) - 0.5).toFixed(7))}
                  className="text-xs text-dorex-accent mt-1 ml-1"
                >
                  Use max
                </button>
              )}
            </div>

            {/* Memo */}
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

            {/* Transfer method */}
            <div>
              <label className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2 block">
                Transfer Method
              </label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { method: 'qr', icon: <QrCode size={18} />, label: 'QR Code' },
                  { method: 'bluetooth', icon: <Bluetooth size={18} />, label: 'Bluetooth' },
                  { method: 'online', icon: <Send size={18} />, label: 'Online' },
                ] as { method: TransferMethod; icon: React.ReactNode; label: string }[]).map((opt) => (
                  <button
                    key={opt.method}
                    onClick={() => setMethod(opt.method)}
                    className={`flex flex-col items-center gap-2 py-3 rounded-xl border transition-all ${
                      method === opt.method
                        ? 'border-dorex-accent bg-dorex-accent/10 text-dorex-accent'
                        : 'border-dorex-border bg-dorex-card text-dorex-text-dim'
                    }`}
                  >
                    {opt.icon}
                    <span className="text-xs font-medium">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                <AlertTriangle size={14} />
                {error}
              </div>
            )}

            <div className="pt-2">
              <button
                onClick={handleFormSubmit}
                className="btn-accent w-full py-4 rounded-2xl bg-dorex-accent text-dorex-bg font-bold text-base transition-all"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {/* ─── PIN STEP ─── */}
        {step === 'pin' && (
          <div className="animate-slide-up">
            <div className="mb-8">
              <h2 className="text-2xl font-display font-bold text-dorex-text mb-2">Confirm with PIN</h2>
              <p className="text-dorex-text-dim text-sm">
                Sending <span className="text-dorex-accent font-semibold">{amount} XLM</span> to {recipient.substring(0, 8)}...
              </p>
            </div>

            <div className="mb-6">
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter PIN"
                autoFocus
                className="w-full bg-dorex-card border border-dorex-border rounded-xl px-4 py-4 text-dorex-text text-2xl tracking-widest font-mono text-center placeholder-dorex-muted"
                maxLength={8}
              />
            </div>

            <button
              onClick={handleSend}
              disabled={isLoading || pin.length < 4}
              className="btn-accent w-full py-4 rounded-2xl bg-dorex-accent text-dorex-bg font-bold text-base disabled:opacity-40 transition-all"
            >
              {isLoading ? 'Signing transaction...' : 'Send Payment'}
            </button>
          </div>
        )}

        {/* ─── SUCCESS ─── */}
        {step === 'success' && (
          <div className="flex flex-col items-center justify-center min-h-[60vh] animate-fade-in text-center">
            <div className="w-20 h-20 rounded-full bg-dorex-accent/20 border-2 border-dorex-accent flex items-center justify-center mb-6 glow-pulse">
              <CheckCircle size={40} className="text-dorex-accent" />
            </div>
            <h2 className="text-2xl font-display font-bold text-dorex-text mb-2">
              Payment Signed!
            </h2>
            <p className="text-dorex-text-dim text-sm mb-2">
              Your transaction has been signed and queued for settlement.
            </p>
            <p className="text-xs text-dorex-text-dim bg-dorex-card px-3 py-1.5 rounded-full font-mono mb-8">
              {txId.substring(0, 16)}...
            </p>

            <div className="p-4 rounded-xl bg-dorex-amber/10 border border-dorex-amber/20 text-sm text-dorex-text-dim mb-8 max-w-xs">
              The transaction will automatically settle on Stellar when your device connects to the internet.
            </div>

            <div className="flex gap-3 w-full">
              <button
                onClick={() => router.push('/dashboard')}
                className="flex-1 py-4 rounded-2xl bg-dorex-card border border-dorex-border text-dorex-text font-semibold"
              >
                Home
              </button>
              <button
                onClick={() => { setStep('form'); setRecipient(''); setAmount(''); setMemo(''); setPin(''); }}
                className="flex-1 py-4 rounded-2xl bg-dorex-accent text-dorex-bg font-bold"
              >
                Send Again
              </button>
            </div>
          </div>
        )}

        {/* ─── ERROR ─── */}
        {step === 'error' && (
          <div className="flex flex-col items-center justify-center min-h-[60vh] animate-fade-in text-center">
            <div className="w-20 h-20 rounded-full bg-red-500/10 border-2 border-red-500/30 flex items-center justify-center mb-6">
              <X size={40} className="text-red-400" />
            </div>
            <h2 className="text-2xl font-display font-bold text-dorex-text mb-2">
              Transaction Failed
            </h2>
            <p className="text-dorex-text-dim text-sm mb-8">{error}</p>
            <button
              onClick={() => { setStep('form'); setPin(''); setError(''); }}
              className="w-full py-4 rounded-2xl bg-dorex-accent text-dorex-bg font-bold"
            >
              Try Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
