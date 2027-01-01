import React from 'react';
import { cn } from '@/lib/utils';

type BadgeTone = 'neutral' | 'bronze' | 'emerald' | 'warning' | 'danger' | 'charcoal';

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'border-[rgba(34,35,33,0.14)] bg-[#EAE3D7]/70 text-[#222321]',
  bronze: 'border-[#A88962]/45 bg-[#A88962]/12 text-[#7D613E]',
  emerald: 'border-emerald-700/25 bg-emerald-50 text-emerald-800',
  warning: 'border-amber-700/25 bg-amber-50 text-amber-800',
  danger: 'border-red-700/25 bg-red-50 text-red-700',
  charcoal: 'border-[#222321] bg-[#222321] text-[#F5F1E9]',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em]',
        toneClasses[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
