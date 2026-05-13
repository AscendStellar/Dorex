'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDorexStore } from '@/store/dorex';
import { SettingsDB } from '@/lib/offline/database';
import { getSyncEngine } from '@/lib/offline/sync';
import {
  ChevronLeft, ChevronRight, RefreshCw, Wifi, Shield,
  Trash2, Info, Moon, Globe, Bell, Store,
} from 'lucide-react';

export default function SettingsPage() {
  const router = useRouter();
  const { settings, setSettings, activeWallet, isMerchantMode, toggleMerchantMode, connectivity, isSyncing, setSyncing, setLastSyncAt } = useDorexStore();
  const [saved, setSaved] = useState(false);

  const handleSetting = async (key: keyof typeof settings, value: unknown) => {
    setSettings({ [key]: value } as Parameters<typeof setSettings>[0]);
    await SettingsDB.set(key, value);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const handleManualSync = async () => {
    if (!connectivity.isOnline || isSyncing) return;
    setSyncing(true);
    const engine = getSyncEngine();
    await engine.triggerSync();
    setLastSyncAt(Date.now());
    setSyncing(false);
  };

  const rows = [
    {
      section: 'Network',
      items: [
        {
          icon: <Globe size={16} />,
          label: 'Network',
          value: settings.network,
          action: () => handleSetting('network', settings.network === 'testnet' ? 'mainnet' : 'testnet'),
          badge: settings.network,
          badgeColor: settings.network === 'testnet' ? 'text-dorex-blue bg-dorex-blue/10 border-dorex-blue/20' : 'text-dorex-accent bg-dorex-accent/10 border-dorex-accent/20',
        },
        {
          icon: <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} />,
          label: 'Auto Sync',
          value: settings.autoSync,
          action: () => handleSetting('autoSync', !settings.autoSync),
          toggle: true,
        },
        {
          icon: <Wifi size={16} />,
          label: 'Sync Now',
          sublabel: connectivity.isOnline ? 'Online' : 'Offline',
          action: handleManualSync,
          disabled: !connectivity.isOnline || isSyncing,
        },
      ],
    },
    {
      section: 'Security',
      items: [
        {
          icon: <Shield size={16} />,
          label: 'Offline Spend Limit',
          sublabel: `${settings.offlineSpendingLimit} XLM per transaction`,
          action: () => {},
        },
        {
          icon: <Shield size={16} />,
          label: 'Daily Offline Limit',
          sublabel: `${settings.dailyOfflineLimit} XLM per day`,
          action: () => {},
        },
      ],
    },
    {
      section: 'Merchant',
      items: [
        {
          icon: <Store size={16} />,
          label: 'Merchant Mode',
          value: isMerchantMode,
          action: toggleMerchantMode,
          toggle: true,
        },
      ],
    },
    {
      section: 'About',
      items: [
        {
          icon: <Info size={16} />,
          label: 'Dorex v1.0.0',
          sublabel: 'Open-source · Built on Stellar',
          action: () => {},
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-dorex-bg flex flex-col">
      <header className="flex items-center gap-3 px-4 pt-12 pb-6">
        <button onClick={() => router.back()} className="w-9 h-9 rounded-full bg-dorex-card border border-dorex-border flex items-center justify-center">
          <ChevronLeft size={18} className="text-dorex-text" />
        </button>
        <h1 className="text-xl font-display font-bold text-dorex-text flex-1">Settings</h1>
        {saved && <span className="text-xs text-dorex-accent font-semibold">Saved</span>}
      </header>

      {/* Wallet info */}
      {activeWallet && (
        <div className="mx-4 mb-4 p-4 rounded-2xl bg-dorex-card border border-dorex-border">
          <p className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wide mb-1">{activeWallet.label}</p>
          <p className="text-xs font-mono text-dorex-text-dim break-all">{activeWallet.publicKey}</p>
          <div className="flex items-center gap-3 mt-2">
            <span className={`text-xs px-2 py-0.5 rounded-full border capitalize ${
              activeWallet.network === 'testnet'
                ? 'text-dorex-blue bg-dorex-blue/10 border-dorex-blue/20'
                : 'text-dorex-accent bg-dorex-accent/10 border-dorex-accent/20'
            }`}>
              {activeWallet.network}
            </span>
            <span className="text-xs text-dorex-accent font-mono font-semibold">
              {parseFloat(activeWallet.balance).toFixed(4)} XLM
            </span>
          </div>
        </div>
      )}

      <div className="flex-1 px-4 pb-32 space-y-5">
        {rows.map((section) => (
          <div key={section.section}>
            <p className="text-xs font-semibold text-dorex-text-dim uppercase tracking-wider mb-2 ml-1">
              {section.section}
            </p>
            <div className="rounded-2xl bg-dorex-card border border-dorex-border overflow-hidden divide-y divide-dorex-border">
              {section.items.map((item, i) => (
                <button
                  key={i}
                  onClick={item.action}
                  disabled={item.disabled}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-dorex-border/30 transition-colors disabled:opacity-40"
                >
                  <span className="text-dorex-text-dim">{item.icon}</span>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-dorex-text">{item.label}</p>
                    {item.sublabel && <p className="text-xs text-dorex-text-dim mt-0.5">{item.sublabel}</p>}
                  </div>
                  {item.toggle !== undefined ? (
                    <div className={`w-11 h-6 rounded-full transition-all relative ${item.value ? 'bg-dorex-accent' : 'bg-dorex-border'}`}>
                      <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${item.value ? 'left-6' : 'left-1'}`} />
                    </div>
                  ) : item.badge ? (
                    <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold capitalize ${item.badgeColor}`}>
                      {item.badge}
                    </span>
                  ) : (
                    <ChevronRight size={16} className="text-dorex-muted" />
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}

        {/* Danger zone */}
        <div>
          <p className="text-xs font-semibold text-red-400/70 uppercase tracking-wider mb-2 ml-1">Danger Zone</p>
          <div className="rounded-2xl bg-dorex-card border border-red-500/20 overflow-hidden">
            <button className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-red-500/5 transition-colors">
              <Trash2 size={16} className="text-red-400" />
              <div className="flex-1">
                <p className="text-sm font-medium text-red-400">Remove Wallet</p>
                <p className="text-xs text-dorex-text-dim mt-0.5">Permanently delete local data</p>
              </div>
              <ChevronRight size={16} className="text-red-400/50" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
