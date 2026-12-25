import type { ReactNode } from 'react';

/** A Progress card: the phone's large-title panel, or the desktop dashboard's card with a small heading. */
export function Panel({ title, hint, action, desk, className = '', children }: { title: string; hint?: ReactNode; action?: ReactNode; desk: boolean; className?: string; children: ReactNode }) {
  return (
    <section className={`${desk ? 'rounded-card' : 'rounded-panel'} bg-cell p-5 card-edge ${className}`}>
      <div className={`mb-3 flex ${desk ? 'min-h-7 items-center gap-3' : 'items-baseline justify-between'}`}>
        <h2 className={desk ? 'min-w-0 flex-1 truncate text-callout font-semibold' : 'text-title3 font-bold tracking-tight'}>{title}</h2>
        {hint && <span className="num shrink-0 text-footnote text-label2">{hint}</span>}
        {action}
      </div>
      {children}
    </section>
  );
}
