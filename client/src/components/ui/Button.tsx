import { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  children: ReactNode;
}

const variants: Record<Variant, string> = {
  primary:
    'bg-orange-700 text-white enabled:hover:bg-orange-800 focus:ring-orange-500 border border-orange-500/30 font-semibold shadow-xs',
  secondary:
    'bg-slate-100 text-slate-950 hover:bg-slate-200 focus:ring-slate-500 border border-slate-300 font-semibold',
  danger:
    'bg-red-700 text-white hover:bg-red-600 focus:ring-red-500 border border-red-600/40 font-semibold',
  ghost:
    'bg-transparent text-slate-700 hover:bg-slate-100 focus:ring-slate-400 font-medium',
  outline:
    'border border-slate-300 text-slate-800 bg-white hover:bg-slate-100 hover:border-slate-400 focus:ring-slate-400 font-medium shadow-xs',
};

const sizes: Record<Size, string> = {
  sm: 'px-3 py-2 text-xs gap-1.5',
  md: 'px-4 py-2.5 text-sm gap-2',
  lg: 'px-5 py-3 text-sm gap-2',
};

export function Button({
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button type={type} aria-busy={loading || undefined}
      className={cn(
        'inline-flex min-h-11 max-w-full items-center justify-center self-start rounded-xl transition-colors',
        'focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-offset-slate-950',
        'disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 disabled:border-slate-300 disabled:shadow-none',
        variants[variant],
        sizes[size],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <svg
          className="animate-spin h-3.5 w-3.5 flex-shrink-0"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      )}
      {children}
    </button>
  );
}
