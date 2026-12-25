import type { ReactNode } from 'react';
import { X } from '../ui/icons';
import { useOverflows } from '../ui/overflows';

export type MissedRow = { ask: string; answer: ReactNode };

/**
 * What a quiz round missed: what was asked, then what it was. On a screen too short for every row it scrolls
 * and fades at the foot, so a hidden answer never looks like the end of the list.
 */
export function MissedList({ rows }: { rows: readonly MissedRow[] }) {
  const [box, scrolls] = useOverflows();
  return (
    // The fade would cut the scroller's own focus ring, so the ring draws on this wrapper (styles.css).
    <div className="has-scroller mx-auto mb-3 flex min-h-0 w-full max-w-(--result-w) flex-col rounded-card lg:mb-0">
      <div ref={box} {...(scrolls && { tabIndex: 0, role: 'region', 'aria-label': 'Missed answers' })} className="thin-scroll fade-more min-h-0 overflow-y-auto overscroll-contain rounded-card bg-cell">
        <ul aria-label="Missed">
          {rows.map((m, i) => (
            <li key={i} className={`flex min-h-12 items-center gap-3 px-4 ${i ? 'shadow-[inset_0_0.5px_0_var(--sep)]' : ''}`}>
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-bad/12 text-bad" aria-hidden>
                <X size={14} weight="bold" />
              </span>
              <span className="min-w-0 flex-1 truncate text-body text-label2">{m.ask}</span>
              <span className="shrink-0 text-title3 font-bold">{m.answer}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
