/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        dorex: {
          bg: '#0A0E1A',
          surface: '#111827',
          card: '#1A2235',
          border: '#1E2D45',
          accent: '#00C896',
          'accent-dim': '#00A07A',
          'accent-glow': 'rgba(0,200,150,0.15)',
          amber: '#F59E0B',
          red: '#EF4444',
          blue: '#3B82F6',
          muted: '#4B5563',
          subtle: '#6B7280',
          text: '#E5E7EB',
          'text-dim': '#9CA3AF',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'sans-serif'],
        body: ['var(--font-body)', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.4s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'ping-slow': 'ping 2s cubic-bezier(0, 0, 0.2, 1) infinite',
        shimmer: 'shimmer 1.5s infinite',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: 0 }, '100%': { opacity: 1 } },
        slideUp: { '0%': { transform: 'translateY(20px)', opacity: 0 }, '100%': { transform: 'translateY(0)', opacity: 1 } },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
      },
      boxShadow: {
        accent: '0 0 20px rgba(0,200,150,0.25)',
        'accent-lg': '0 0 40px rgba(0,200,150,0.2)',
        card: '0 4px 24px rgba(0,0,0,0.4)',
      },
    },
  },
  plugins: [],
};
