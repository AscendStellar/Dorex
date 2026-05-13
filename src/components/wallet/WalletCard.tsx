'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { refreshWalletBalance } from '@/lib/offline/wallet';
import { useDorexStore } from '@/store/dorex';
import { RefreshCw, Eye, EyeOff, Copy, CheckCircle, ExternalLink } from 'lucide-react';
import type { DorexWallet } from '@/types';

interface WalletCardProps {
  wallet: DorexWallet;
}

export default function WalletCard({ wallet }: WalletCardProps) {
  const { updateWalletBalance, connectivity } = useDorexStore();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState(false);
  const router = useRouter();

  const handleRefresh = async () => {
    if (!connectivity.isOnline || isRefreshing) return;
    setIsRefreshing(true);
    try {
      const balance = await refreshWalletBalance(wallet.id);
      updateWalletBalance(wallet.id, balance);
    } catch {
      // Silently fail — user is likely offline
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(wallet.publicKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const explorerUrl =
    wallet.network === 'testnet'
      ? `https://stellar.expert/explorer/testnet/account/${wallet.publicKey}`
      : `https://stellar.expert/explorer/public/account/${wallet.publicKey}`;

  return (
    <div
      className="relative rounded-2xl overflow-hidden p-5"
      style={{
        background: 'linear-gradient(135deg, #111827 0%, #1A2235 60%, #0d1a2d 100%)',
        border: '1px solid rgba(0,200,150,0.2)',
        boxShadow: '0 8px 40px rgba(0,0,0,0.4), 0 0 40px rgba(0,200,150,0.06)',
      }}
    >
      {/* Background grid pattern */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: 'linear-gradient(rgba(0,200,150,1) 1px, transparent 1px), linear-gradient(90deg, rgba(0,200,150,1) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Glow orb */}
      <div
        className="absolute -top-8 -right-8 w-40 h-40 rounded-full opacity-20 pointer-events-none"
        style={{ background: 'radial-gradient(circle, #00C896 0%, transparent 70%)' }}
      />

      <div className="relative">
        {/* Top row */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <p className="text-xs text-dorex-text-dim font-medium mb-1">{wallet.label}</p>
            <span
              className={`text-xs px-2 py-0.5 rounded-full border font-semibold capitalize ${
                wallet.network === 'testnet'
                  ? 'text-dorex-blue bg-dorex-blue/10 border-dorex-blue/20'
                  : 'text-dorex-accent bg-dorex-accent/10 border-dorex-accent/20'
              }`}
            >
              {wallet.network}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRefresh}
              disabled={!connectivity.isOnline || isRefreshing}
              className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-dorex-text-dim disabled:opacity-30"
            >
              <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* Balance */}
        <div className="mb-6">
          <p className="text-xs text-dorex-text-dim mb-1 uppercase tracking-wide">Balance</p>
          <p className="text-4xl font-display font-black text-dorex-text tracking-tight">
            {parseFloat(wallet.balance).toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 4,
            })}
            <span className="text-lg font-semibold text-dorex-accent ml-2">XLM</span>
          </p>
          {wallet.lastSynced && (
            <p className="text-xs text-dorex-muted mt-1">
              Updated {new Date(wallet.lastSynced).toLocaleTimeString()}
            </p>
          )}
        </div>

        {/* Public key */}
        <div className="flex items-center gap-2 p-3 rounded-xl bg-black/20 border border-white/5">
          <p className="flex-1 text-xs font-mono text-dorex-text-dim truncate">
            {showKey
              ? wallet.publicKey
              : `${wallet.publicKey.substring(0, 10)}...${wallet.publicKey.substring(wallet.publicKey.length - 6)}`}
          </p>
          <button onClick={() => setShowKey(!showKey)} className="text-dorex-muted flex-shrink-0">
            {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
          <button onClick={handleCopy} className="text-dorex-muted flex-shrink-0">
            {copied ? <CheckCircle size={13} className="text-dorex-accent" /> : <Copy size={13} />}
          </button>
          <a
            href={explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-dorex-muted flex-shrink-0"
          >
            <ExternalLink size={13} />
          </a>
        </div>
      </div>
    </div>
  );
}
