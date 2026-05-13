'use client';
import {
  ArrowUpRight, ArrowDownLeft, Clock, CheckCircle,
  XCircle, AlertTriangle, Wifi, WifiOff, Bluetooth, QrCode,
} from 'lucide-react';
import type { OfflineTransaction, TransferMethod } from '@/types';

interface TransactionListProps {
  transactions: OfflineTransaction[];
  walletPublicKey?: string;
  showAll?: boolean;
}

export default function TransactionList({
  transactions,
  walletPublicKey,
  showAll = false,
}: TransactionListProps) {
  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="w-12 h-12 rounded-full bg-dorex-card flex items-center justify-center mb-3">
          <Clock size={20} className="text-dorex-muted" />
        </div>
        <p className="text-sm text-dorex-text-dim">No transactions yet</p>
        <p className="text-xs text-dorex-muted mt-1">Send or receive your first payment</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {transactions.map((tx) => (
        <TransactionRow key={tx.id} tx={tx} walletPublicKey={walletPublicKey} />
      ))}
    </div>
  );
}

function TransactionRow({ tx, walletPublicKey }: { tx: OfflineTransaction; walletPublicKey?: string }) {
  const isSent = tx.senderPublicKey === walletPublicKey;
  const counterparty = isSent ? tx.receiverPublicKey : tx.senderPublicKey;

  const statusConfig = {
    pending_local: { icon: <WifiOff size={11} />, label: 'Offline', color: 'text-dorex-amber bg-dorex-amber/10' },
    pending_sync: { icon: <Clock size={11} />, label: 'Syncing', color: 'text-dorex-blue bg-dorex-blue/10' },
    submitted: { icon: <Clock size={11} />, label: 'Submitted', color: 'text-dorex-blue bg-dorex-blue/10' },
    confirmed: { icon: <CheckCircle size={11} />, label: 'Confirmed', color: 'text-dorex-accent bg-dorex-accent/10' },
    failed: { icon: <XCircle size={11} />, label: 'Failed', color: 'text-red-400 bg-red-400/10' },
    expired: { icon: <AlertTriangle size={11} />, label: 'Expired', color: 'text-dorex-muted bg-dorex-muted/10' },
    conflict: { icon: <AlertTriangle size={11} />, label: 'Conflict', color: 'text-red-400 bg-red-400/10' },
  };

  const methodIcons: Record<TransferMethod, React.ReactNode> = {
    bluetooth: <Bluetooth size={10} />,
    qr: <QrCode size={10} />,
    p2p: <Wifi size={10} />,
    online: <Wifi size={10} />,
  };

  const status = statusConfig[tx.status];
  const date = new Date(tx.createdAt);
  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  const isToday = date.toDateString() === new Date().toDateString();

  return (
    <div className="flex items-center gap-3 p-3.5 rounded-xl bg-dorex-card border border-dorex-border hover:border-dorex-accent/20 transition-all">
      {/* Direction icon */}
      <div
        className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
          tx.type === 'receive'
            ? 'bg-dorex-accent/10 text-dorex-accent'
            : 'bg-red-400/10 text-red-400'
        }`}
      >
        {tx.type === 'receive' ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
      </div>

      {/* Details */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <p className="text-sm font-semibold text-dorex-text truncate">
            {tx.type === 'receive' ? 'Received' : 'Sent'}
          </p>
          <span className="text-dorex-muted">{methodIcons[tx.transferMethod]}</span>
        </div>
        <p className="text-xs text-dorex-text-dim font-mono truncate">
          {counterparty.substring(0, 8)}...{counterparty.substring(counterparty.length - 4)}
        </p>
        {tx.memo && (
          <p className="text-xs text-dorex-muted truncate mt-0.5">"{tx.memo}"</p>
        )}
      </div>

      {/* Amount + status */}
      <div className="text-right flex-shrink-0">
        <p
          className={`text-sm font-bold font-mono ${
            tx.type === 'receive' ? 'text-dorex-accent' : 'text-dorex-text'
          }`}
        >
          {tx.type === 'receive' ? '+' : '-'}
          {parseFloat(tx.amount).toFixed(4)}
        </p>
        <p className="text-[10px] text-dorex-muted mb-1">{tx.asset}</p>
        <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${status.color}`}>
          {status.icon}
          {status.label}
        </span>
        <p className="text-[10px] text-dorex-muted mt-1">{isToday ? timeStr : dateStr}</p>
      </div>
    </div>
  );
}
