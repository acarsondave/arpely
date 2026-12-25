import type { CSSProperties, ReactNode } from 'react';

type PaneHeaderProps = { title: ReactNode; sub?: ReactNode; actions?: ReactNode; className?: string };

/**
 * The title row every desktop pane owns (there is no app top bar). One h1 per page; `sub` is the
 * one-line context under it (date, module, count), shown only when there is something true to say.
 */
export function PaneHeader({ title, sub, actions, className = '' }: PaneHeaderProps) {
  return (
    <header className={`flex min-h-16 shrink-0 items-center gap-4 ${className}`}>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-large leading-tight font-bold tracking-tight">{title}</h1>
        {sub && <p className="num mt-0.5 truncate text-callout text-label2">{sub}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2.5">{actions}</div>}
    </header>
  );
}

const READ = { text: 680, form: 760, wide: 1280, dash: 1560 } as const;

type ReadingWidthProps = { size?: keyof typeof READ; align?: 'center' | 'start'; className?: string; style?: CSSProperties; children: ReactNode };

/** Caps a column at a readable width: text 680 · form 760 · wide 1280 · dash 1560. */
export function ReadingWidth({ size = 'text', align = 'center', className = '', style, children }: ReadingWidthProps) {
  return (
    <div className={`w-full ${align === 'center' ? 'mx-auto' : ''} ${className}`} style={{ maxWidth: READ[size], ...style }}>
      {children}
    </div>
  );
}
