import type { ReactNode } from 'react';

export type BadgeTone = 'purple' | 'emerald' | 'rose' | 'amber' | 'slate';

const TONE_CLASSES: Record<BadgeTone, string> = {
  purple: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
  amber: 'bg-amber-50 text-[#92400E] border-amber-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

interface BadgeProps {
  tone: BadgeTone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone, icon, children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

