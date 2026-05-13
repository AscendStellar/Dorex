/**
 * Dorex App Initialization Hook
 * Loads wallets, settings, and connectivity on app start
 */
'use client';
import { useEffect, useCallback } from 'react';
import { useDorexStore } from '@/store/dorex';
import { WalletDB, TransactionDB, SyncQueueDB, SettingsDB } from '@/lib/offline/database';
import { getSyncEngine } from '@/lib/offline/sync';
import { checkHorizonConnectivity } from '@/lib/stellar/sdk';

export function useAppInit() {
  const {
    setActiveWallet,
    setWallets,
    setTransactions,
    setPendingCount,
    setConnectivity,
    setSettings,
    setSyncing,
    setLastSyncAt,
    settings,
  } = useDorexStore();

  const loadWallets = useCallback(async () => {
    const wallets = await WalletDB.getAll();
    setWallets(wallets);
    const active = wallets.find((w) => w.isActive);
    if (active) setActiveWallet(active);
  }, [setWallets, setActiveWallet]);

  const loadTransactions = useCallback(async () => {
    const activeWallet = await WalletDB.getActive();
    if (!activeWallet) return;
    const txs = await TransactionDB.getByWallet(activeWallet.publicKey);
    setTransactions(txs);
    const pending = await SyncQueueDB.count();
    setPendingCount(pending);
  }, [setTransactions, setPendingCount]);

  const loadSettings = useCallback(async () => {
    const stored = await SettingsDB.getAll();
    if (Object.keys(stored).length > 0) {
      setSettings(stored as Parameters<typeof setSettings>[0]);
    }
  }, [setSettings]);

  const checkConnectivity = useCallback(async () => {
    const isOnline = navigator.onLine;
    let horizonReachable = false;

    if (isOnline) {
      horizonReachable = await checkHorizonConnectivity(settings.network);
    }

    const pending = await SyncQueueDB.count();
    setConnectivity({
      isOnline,
      stellarHorizonReachable: horizonReachable,
      pendingSyncCount: pending,
      lastOnlineAt: isOnline ? Date.now() : undefined,
    });
  }, [settings.network, setConnectivity]);

  useEffect(() => {
    // Initialize everything
    Promise.all([loadWallets(), loadSettings(), loadTransactions(), checkConnectivity()]);

    // Set up sync engine
    const engine = getSyncEngine();

    const unsyncListener = engine.onSync((result) => {
      if (result.synced > 0) {
        setLastSyncAt(Date.now());
        loadWallets();
        loadTransactions();
      }
      setSyncing(false);
    });

    const unconnListener = engine.onConnectivityChange((online) => {
      setConnectivity({ isOnline: online, lastOnlineAt: online ? Date.now() : undefined });
      if (online) checkConnectivity();
    });

    // Browser online/offline events
    const handleOnline = () => setConnectivity({ isOnline: true, lastOnlineAt: Date.now() });
    const handleOffline = () => setConnectivity({ isOnline: false });

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsyncListener();
      unconnListener();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [loadWallets, loadSettings, loadTransactions, checkConnectivity, setConnectivity, setSyncing, setLastSyncAt]);

  return { loadWallets, loadTransactions, loadSettings };
}

export function useConnectivity() {
  const { connectivity, isSyncing } = useDorexStore();
  return { ...connectivity, isSyncing };
}
