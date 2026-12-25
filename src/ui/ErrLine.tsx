import type { ReactNode } from 'react';
import { WarningCircle } from './icons';
import { InfoTip } from './InfoTip';

/** A problem with a way past it: any explanation sits in the tip, not under the line. */
export function ErrLine({
  children,
  tip,
  action,
  tone = 'bad',
  className = '',
}: {
  children: ReactNode;
  tip?: string;
  action?: ReactNode;
  tone?: 'bad' | 'warn';
  className?: string;
}) {
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={`flex min-h-12 items-center gap-2.5 rounded-2xl py-1.5 pr-1.5 pl-3.5 ${tone === 'bad' ? 'bg-bad-bg' : 'bg-tint-bg'} ${className}`}
    >
      <WarningCircle size={20} weight="fill" className={`shrink-0 ${tone === 'bad' ? 'text-bad' : 'text-tint'}`} aria-hidden />
      <span className="min-w-0 flex-1 text-subhead leading-snug font-medium text-label">{children}</span>
      {tip && <InfoTip text={tip} />}
      {action}
    </div>
  );
}
