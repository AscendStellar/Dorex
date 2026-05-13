interface DorexLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export default function DorexLogo({ size = 'md' }: DorexLogoProps) {
  const sizes = {
    sm: { container: 'w-7 h-7 rounded-lg', text: 'text-sm', label: 'text-base' },
    md: { container: 'w-8 h-8 rounded-xl', text: 'text-base', label: 'text-xl' },
    lg: { container: 'w-14 h-14 rounded-2xl', text: 'text-2xl', label: 'text-3xl' },
  };

  const s = sizes[size];

  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`${s.container} bg-dorex-accent flex items-center justify-center flex-shrink-0`}
        style={{ boxShadow: '0 0 16px rgba(0,200,150,0.4)' }}
      >
        <span className={`font-display font-black text-dorex-bg ${s.text}`}>D</span>
      </div>
      {size !== 'sm' && (
        <span className={`font-display font-black text-dorex-text tracking-tight ${s.label}`}>
          Dorex
        </span>
      )}
    </div>
  );
}
