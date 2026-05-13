/**
 * Dorex Zustand Store
 * Global app state management
 */
import { create } from 'zustand';
import type { DorexWallet, OfflineTransaction, ConnectivityState, AppSettings } from '@/types';

interface DorexStore {
  // Wallet State
  activeWallet: DorexWallet | null;
  wallets: DorexWallet[];
  setActiveWallet: (wallet: DorexWallet | null) => void;
  setWallets: (wallets: DorexWallet[]) => void;
  updateWalletBalance: (id: string, balance: string) => void;

  // Transaction State
  transactions: OfflineTransaction[];
  pendingCount: number;
  setTransactions: (txs: OfflineTransaction[]) => void;
  addTransaction: (tx: OfflineTransaction) => void;
  updateTransaction: (id: string, update: Partial<OfflineTransaction>) => void;
  setPendingCount: (count: number) => void;

  // Connectivity
  connectivity: ConnectivityState;
  setConnectivity: (state: Partial<ConnectivityState>) => void;

  // Settings
  settings: AppSettings;
  setSettings: (settings: Partial<AppSettings>) => void;

  // UI State
  isLoading: boolean;
  setLoading: (loading: boolean) => void;
  error: string | null;
  setError: (error: string | null) => void;
  successMessage: string | null;
  setSuccessMessage: (msg: string | null) => void;

  // Auth
  isAuthenticated: boolean;
  setAuthenticated: (auth: boolean) => void;
  isMerchantMode: boolean;
  toggleMerchantMode: () => void;

  // Sync
  isSyncing: boolean;
  lastSyncAt: number | null;
  setSyncing: (syncing: boolean) => void;
  setLastSyncAt: (time: number) => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  network: 'testnet',
  autoSync: true,
  offlineSpendingLimit: '100',
  dailyOfflineLimit: '500',
  requireBiometrics: false,
  encryptionVersion: 1,
  currency: 'NGN',
  language: 'en',
  merchantMode: false,
};

const DEFAULT_CONNECTIVITY: ConnectivityState = {
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  lastOnlineAt: null,
  stellarHorizonReachable: false,
  pendingSyncCount: 0,
};

export const useDorexStore = create<DorexStore>((set) => ({
  // Wallet
  activeWallet: null,
  wallets: [],
  setActiveWallet: (wallet) => set({ activeWallet: wallet }),
  setWallets: (wallets) => set({ wallets }),
  updateWalletBalance: (id, balance) =>
    set((state) => ({
      wallets: state.wallets.map((w) => (w.id === id ? { ...w, balance } : w)),
      activeWallet: state.activeWallet?.id === id ? { ...state.activeWallet, balance } : state.activeWallet,
    })),

  // Transactions
  transactions: [],
  pendingCount: 0,
  setTransactions: (transactions) => set({ transactions }),
  addTransaction: (tx) => set((state) => ({ transactions: [tx, ...state.transactions] })),
  updateTransaction: (id, update) =>
    set((state) => ({
      transactions: state.transactions.map((t) => (t.id === id ? { ...t, ...update } : t)),
    })),
  setPendingCount: (pendingCount) => set({ pendingCount }),

  // Connectivity
  connectivity: DEFAULT_CONNECTIVITY,
  setConnectivity: (update) =>
    set((state) => ({ connectivity: { ...state.connectivity, ...update } })),

  // Settings
  settings: DEFAULT_SETTINGS,
  setSettings: (update) =>
    set((state) => ({ settings: { ...state.settings, ...update } })),

  // UI
  isLoading: false,
  setLoading: (isLoading) => set({ isLoading }),
  error: null,
  setError: (error) => set({ error }),
  successMessage: null,
  setSuccessMessage: (successMessage) => set({ successMessage }),

  // Auth
  isAuthenticated: false,
  setAuthenticated: (isAuthenticated) => set({ isAuthenticated }),
  isMerchantMode: false,
  toggleMerchantMode: () => set((state) => ({ isMerchantMode: !state.isMerchantMode })),

  // Sync
  isSyncing: false,
  lastSyncAt: null,
  setSyncing: (isSyncing) => set({ isSyncing }),
  setLastSyncAt: (lastSyncAt) => set({ lastSyncAt }),
}));
