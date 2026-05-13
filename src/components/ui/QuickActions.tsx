'use client';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, ArrowDownLeft, QrCode, Store } from 'lucide-react';

export default function QuickActions() {
  const router = useRouter();

  const actions = [
    {
      icon: <ArrowUpRight size={22} />,
      label: 'Send',
      href: '/send',
      color: 'text-dorex-accent',
      bg: 'bg-dorex-accent/10 border-dorex-accent/20',
    },
    {
      icon: <ArrowDownLeft size={22} />,
      label: 'Receive',
      href: '/receive',
      color: 'text-dorex-blue',
      bg: 'bg-dorex-blue/10 border-dorex-blue/20',
    },
    {
      icon: <QrCode size={22} />,
      label: 'Scan',
      href: '/scan',
      color: 'text-dorex-amber',
      bg: 'bg-dorex-amber/10 border-dorex-amber/20',
    },
    {
      icon: <Store size={22} />,
      label: 'Merchant',
      href: '/merchant',
      color: 'text-purple-400',
      bg: 'bg-purple-400/10 border-purple-400/20',
    },
  ];

  return (
    <div className="grid grid-cols-4 gap-3">
      {actions.map((action) => (
        <button
          key={action.href}
          onClick={() => router.push(action.href)}
          className={`flex flex-col items-center gap-2 py-4 rounded-2xl border ${action.bg} ${action.color} transition-all active:scale-95`}
        >
          {action.icon}
          <span className="text-xs font-semibold">{action.label}</span>
        </button>
      ))}
    </div>
  );
}
