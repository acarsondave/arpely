import type { ReactNode } from 'react';

type EmptyStateProps = { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode; tile?: boolean };

/**
 * What a surface shows before there is anything to show: a plain statement of fact, not a promise.
 * `tile` is the dashboard-panel size, so a new player's Progress tile reads as "nothing yet", not a failed load. Its title
 * is a paragraph because the panel owns the heading; in a flex-column panel stretched by its row, it centres in the spare height.
 */
export function EmptyState({ icon, title, children, action, tile }: EmptyStateProps) {
  const Title = tile ? 'p' : 'h2';
  return (
    <div className={`flex flex-col items-center text-center ${tile ? 'flex-1 justify-center px-4 py-8' : 'empty-light px-6 py-14'}`}>
      <span className={`grid place-items-center rounded-full bg-cell2 text-label2 ${tile ? 'mb-3 size-10' : 'mb-4 size-14'}`} aria-hidden>
        {icon}
      </span>
      <Title className={tile ? 'text-subhead font-semibold' : 'text-title3 font-semibold tracking-tight'}>{title}</Title>
      {children && <p className={`mt-1.5 max-w-80 leading-snug text-balance text-label2 ${tile ? 'text-footnote' : 'text-subhead'}`}>{children}</p>}
      {action && <div className="mt-6 w-full max-w-72">{action}</div>}
    </div>
  );
}
