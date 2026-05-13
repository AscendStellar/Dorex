'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createWallet, importWallet, savePin, verifyPin, isPinSet } from '@/lib/offline/wallet';
import { isValidSecretKey } from '@/lib/stellar/sdk';
import { useDorexStore } from '@/store/dorex';
import DorexLogo from '@/components/ui/DorexLogo';
import {
  ChevronRight,
  Eye,
  EyeOff,
  Copy,
  CheckCircle,
  AlertTriangle,
  Wifi,
  WifiOff,
  ArrowLeft,
} from 'lucide-react';

type Step = 'welcome' | 'pin' | 'choice' | 'create' | 'import' | 'backup' | 'done';

export default function OnboardPage() {
  const router = useRouter();
  const { setActiveWallet, setAuthenticated } = useDorexStore();

  const [step, setStep] = useState<Step>('welcome');
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [walletLabel, setWalletLabel] = useState('My Wallet');
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [newWalletKeys, setNewWalletKeys] = useState<{ publicKey: string; secretKey: string } | null>(null);
  const [backedUp, setBackedUp] = useState(false);
  const [copied, setCopied] = useState(false);
  const [network, setNetwork] = useState<'testnet' | 'mainnet'>('testnet');

  const handlePinSubmit = async () => {
    setError('');
    if (pin.length < 4) {
      setError('PIN must be at least 4 digits');
      return;
    }
    if (pin !== pinConfirm) {
      setError('PINs do not match');
      return;
    }
    await savePin(pin);
    setStep('choice');
  };

  const handleCreateWallet = async () => {
    setIsLoading(true);
    setError('');
    try {
      const wallet = await createWallet(walletLabel, pin, network);
      // Get the generated keypair for backup display
      const { generateKeypair } = await import('@/lib/stellar/sdk');
      // We need to show the user the secret key after creation
      // In real flow, we'd decrypt it — for now we simulate
      setNewWalletKeys({
        publicKey: wallet.publicKey,
        secretKey: '(encrypted — use PIN to access)',
      });
      setActiveWallet(wallet);
      setStep('backup');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create wallet');
    } finally {
      setIsLoading(false);
    }
  };

  const handleImportWallet = async () => {
    setIsLoading(true);
    setError('');
    try {
      if (!isValidSecretKey(secretKey.trim())) {
        setError('Invalid Stellar secret key (must start with S)');
        setIsLoading(false);
        return;
      }
      const wallet = await importWallet(secretKey.trim(), walletLabel, pin, network);
      setActiveWallet(wallet);
      setAuthenticated(true);
      router.replace('/dashboard');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to import wallet');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyPublicKey = () => {
    if (newWalletKeys) {
      navigator.clipboard.writeText(newWalletKeys.publicKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDone = () => {
    setAuthenticated(true);
    router.replace('/dashboard');
  };

  return (
    <div className="min-h-screen bg-dorex-bg flex flex-col">
      {/* Background accent */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse 80% 60% at 50% -10%, rgba(0,200,150,0.12) 0%, transparent 70%)',
        }}
      />

      <div className="relative flex-1 flex flex-col px-6 pt-16 pb-12 max-w-md mx-auto w-full">
        {/* Back button */}
        {step !== 'welcome' && step !== 'done' && (
          <button
            onClick={() => {
              const prev: Record<Step, Step> = {
                welcome: 'welcome',
                pin: 'welcome',
                choice: 'pin',
                create: 'choice',
                import: 'choice',
                backup: 'create',
                done: 'backup',
              };
              setStep(prev[step]);
            }}
            className="flex items-center gap-1 text-dorex-text-dim text-sm mb-8 w-fit"
          >
            <ArrowLeft size={16} />
            Back
          </button>
        )}

        {/* ─── WELCOME ─── */}
        {step === 'welcome' && (
          <div className="flex-1 flex flex-col animate-slide-up">
            <div className="flex-1 flex flex-col items-center justify-center text-center">
              <div className="mb-8">
                <DorexLogo size="lg" />
              </div>

              <h1 className="text-4xl font-display font-black text-dorex-text mb-4 leading-tight">
                Pay anyone,
                <br />
                <span className="text-dorex-accent">anywhere.</span>
              </h1>

              <p className="text-dorex-text-dim text-base leading-relaxed mb-8 max-w-xs">
                Offline-first payments powered by Stellar. No internet needed to send money — it syncs when you're back online.
              </p>

              <div className="flex gap-4 mb-10">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-dorex-card border border-dorex-border">
                  <WifiOff size={12} className="text-dorex-accent" />
                  <span className="text-xs text-dorex-text-dim">Works offline</span>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-dorex-card border border-dorex-border">
                  <Wifi size={12} className="text-dorex-blue" />
                  <span className="text-xs text-dorex-text-dim">Settles on Stellar</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setStep('pin')}
              className="btn-accent w-full py-4 rounded-2xl bg-dorex-accent text-dorex-bg font-bold text-base flex items-center justify-center gap-2 transition-all"
            >
              Get Started
              <ChevronRight size={18} />
            </button>

            <p className="text-center text-xs text-dorex-muted mt-4">
              By continuing you agree to the open-source license
            </p>
          </div>
        )}

        {/* ─── SET PIN ─── */}
        {step === 'pin' && (
          <div className="flex-1 flex flex-col animate-slide-up">
            <div className="mb-8">
              <h2 className="text-3xl font-display font-bold text-dorex-text mb-2">Set your PIN</h2>
              <p className="text-dorex-text-dim text-sm">
                This PIN encrypts your wallet locally. Keep it safe.
              </p>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2 block">
                  PIN (min 4 digits)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full bg-dorex-card border border-dorex-border rounded-xl px-4 py-3.5 text-dorex-text text-lg tracking-widest font-mono placeholder-dorex-muted"
                  maxLength={8}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2 block">
                  Confirm PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pinConfirm}
                  onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full bg-dorex-card border border-dorex-border rounded-xl px-4 py-3.5 text-dorex-text text-lg tracking-widest font-mono placeholder-dorex-muted"
                  maxLength={8}
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm mb-4">
                <AlertTriangle size={14} />
                {error}
              </div>
            )}

            <div className="mt-auto">
              <button
                onClick={handlePinSubmit}
                disabled={pin.length < 4 || pinConfirm.length < 4}
                className="btn-accent w-full py-4 rounded-2xl bg-dorex-accent text-dorex-bg font-bold text-base disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                Set PIN
              </button>
            </div>
          </div>
        )}

        {/* ─── CHOICE ─── */}
        {step === 'choice' && (
          <div className="flex-1 flex flex-col animate-slide-up">
            <div className="mb-8">
              <h2 className="text-3xl font-display font-bold text-dorex-text mb-2">
                Set up wallet
              </h2>
              <p className="text-dorex-text-dim text-sm">
                Create a new Stellar wallet or import an existing one.
              </p>
            </div>

            {/* Network selector */}
            <div className="flex rounded-xl overflow-hidden border border-dorex-border mb-6">
              {(['testnet', 'mainnet'] as const).map((net) => (
                <button
                  key={net}
                  onClick={() => setNetwork(net)}
                  className={`flex-1 py-3 text-sm font-semibold capitalize transition-all ${
                    network === net
                      ? 'bg-dorex-accent text-dorex-bg'
                      : 'bg-dorex-card text-dorex-text-dim'
                  }`}
                >
                  {net}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              <button
                onClick={() => setStep('create')}
                className="w-full p-5 rounded-2xl card-glass border border-dorex-border hover:border-dorex-accent/40 text-left transition-all group"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-dorex-text mb-1">Create New Wallet</p>
                    <p className="text-sm text-dorex-text-dim">
                      Generate a fresh Stellar keypair
                    </p>
                  </div>
                  <ChevronRight
                    size={20}
                    className="text-dorex-muted group-hover:text-dorex-accent transition-colors"
                  />
                </div>
              </button>

              <button
                onClick={() => setStep('import')}
                className="w-full p-5 rounded-2xl card-glass border border-dorex-border hover:border-dorex-accent/40 text-left transition-all group"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-dorex-text mb-1">Import Existing Wallet</p>
                    <p className="text-sm text-dorex-text-dim">
                      Enter your Stellar secret key
                    </p>
                  </div>
                  <ChevronRight
                    size={20}
                    className="text-dorex-muted group-hover:text-dorex-accent transition-colors"
                  />
                </div>
              </button>
            </div>
          </div>
        )}

        {/* ─── CREATE WALLET ─── */}
        {step === 'create' && (
          <div className="flex-1 flex flex-col animate-slide-up">
            <div className="mb-8">
              <h2 className="text-3xl font-display font-bold text-dorex-text mb-2">Name your wallet</h2>
              <p className="text-dorex-text-dim text-sm">
                Give your wallet a label. A new Stellar keypair will be generated.
              </p>
            </div>

            <div className="mb-6">
              <label className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2 block">
                Wallet Label
              </label>
              <input
                type="text"
                value={walletLabel}
                onChange={(e) => setWalletLabel(e.target.value)}
                placeholder="e.g. My Main Wallet"
                className="w-full bg-dorex-card border border-dorex-border rounded-xl px-4 py-3.5 text-dorex-text placeholder-dorex-muted"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm mb-4">
                <AlertTriangle size={14} />
                {error}
              </div>
            )}

            <div className="mt-auto">
              <button
                onClick={handleCreateWallet}
                disabled={isLoading || !walletLabel.trim()}
                className="btn-accent w-full py-4 rounded-2xl bg-dorex-accent text-dorex-bg font-bold text-base disabled:opacity-40 transition-all"
              >
                {isLoading ? 'Creating wallet...' : 'Create Wallet'}
              </button>
            </div>
          </div>
        )}

        {/* ─── IMPORT WALLET ─── */}
        {step === 'import' && (
          <div className="flex-1 flex flex-col animate-slide-up">
            <div className="mb-8">
              <h2 className="text-3xl font-display font-bold text-dorex-text mb-2">Import wallet</h2>
              <p className="text-dorex-text-dim text-sm">
                Enter your Stellar secret key (starts with S)
              </p>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2 block">
                  Wallet Label
                </label>
                <input
                  type="text"
                  value={walletLabel}
                  onChange={(e) => setWalletLabel(e.target.value)}
                  placeholder="My Imported Wallet"
                  className="w-full bg-dorex-card border border-dorex-border rounded-xl px-4 py-3.5 text-dorex-text placeholder-dorex-muted"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-2 block">
                  Secret Key
                </label>
                <div className="relative">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={secretKey}
                    onChange={(e) => setSecretKey(e.target.value)}
                    placeholder="SXXXXXXXXXXXXXXXXXX..."
                    className="w-full bg-dorex-card border border-dorex-border rounded-xl px-4 py-3.5 pr-12 text-dorex-text font-mono text-sm placeholder-dorex-muted"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret(!showSecret)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-dorex-muted"
                  >
                    {showSecret ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-dorex-amber/10 border border-dorex-amber/20 text-dorex-amber text-xs mb-6">
              ⚠️ Never share your secret key with anyone. Dorex encrypts it locally with your PIN.
            </div>

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm mb-4">
                <AlertTriangle size={14} />
                {error}
              </div>
            )}

            <div className="mt-auto">
              <button
                onClick={handleImportWallet}
                disabled={isLoading || !secretKey.trim()}
                className="btn-accent w-full py-4 rounded-2xl bg-dorex-accent text-dorex-bg font-bold text-base disabled:opacity-40 transition-all"
              >
                {isLoading ? 'Importing...' : 'Import Wallet'}
              </button>
            </div>
          </div>
        )}

        {/* ─── BACKUP ─── */}
        {step === 'backup' && newWalletKeys && (
          <div className="flex-1 flex flex-col animate-slide-up">
            <div className="mb-6">
              <h2 className="text-3xl font-display font-bold text-dorex-text mb-2">Back up your wallet</h2>
              <p className="text-dorex-text-dim text-sm">
                Save your public key. You'll need your PIN to access your secret key later.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-dorex-accent/5 border border-dorex-accent/20 mb-6">
              <p className="text-xs font-semibold text-dorex-accent uppercase tracking-wide mb-2">
                Public Key
              </p>
              <p className="text-xs font-mono text-dorex-text break-all leading-relaxed">
                {newWalletKeys.publicKey}
              </p>
              <button
                onClick={handleCopyPublicKey}
                className="flex items-center gap-2 mt-3 text-xs text-dorex-accent"
              >
                {copied ? <CheckCircle size={12} /> : <Copy size={12} />}
                {copied ? 'Copied!' : 'Copy public key'}
              </button>
            </div>

            <div className="p-4 rounded-xl bg-dorex-amber/10 border border-dorex-amber/20 mb-6">
              <p className="text-xs font-semibold text-dorex-amber mb-2 flex items-center gap-1.5">
                <AlertTriangle size={12} />
                Important
              </p>
              <p className="text-xs text-dorex-text-dim leading-relaxed">
                Your secret key is encrypted with your PIN and stored only on this device. If you lose your PIN or uninstall the app, you cannot recover your wallet. Write down your secret key and store it offline.
              </p>
            </div>

            <label className="flex items-start gap-3 cursor-pointer mb-6">
              <div
                onClick={() => setBackedUp(!backedUp)}
                className={`w-5 h-5 rounded border-2 flex-shrink-0 mt-0.5 flex items-center justify-center transition-all ${
                  backedUp ? 'bg-dorex-accent border-dorex-accent' : 'border-dorex-border'
                }`}
              >
                {backedUp && <CheckCircle size={12} className="text-dorex-bg" />}
              </div>
              <span className="text-sm text-dorex-text-dim leading-relaxed">
                I understand that I'm responsible for my secret key backup
              </span>
            </label>

            <div className="mt-auto">
              <button
                onClick={handleDone}
                disabled={!backedUp}
                className="btn-accent w-full py-4 rounded-2xl bg-dorex-accent text-dorex-bg font-bold text-base disabled:opacity-40 transition-all"
              >
                Continue to Dorex
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
