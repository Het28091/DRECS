import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'orange';

const badgeStyles: Record<BadgeVariant, string> = {
  default: 'bg-slate-200 text-slate-700',
  success:  'bg-green-100/40  text-green-700  border border-green-300/60',
  warning:  'bg-yellow-100/40 text-yellow-800 border border-yellow-300/60',
  danger:   'bg-red-100/40    text-red-700    border border-red-300/60',
  info:     'bg-orange-100/40   text-orange-700   border border-orange-300/60',
  orange:   'bg-orange-100/40 text-orange-800 border border-orange-300/60',
};

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export function Badge({ children, variant = 'default', className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
        badgeStyles[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
