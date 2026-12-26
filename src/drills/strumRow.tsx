import type { CSSProperties, ReactNode } from 'react';
import type { StrumPattern } from '../audio/pattern';

const ARROW = { down: '↓', up: '↑', rest: '' } as const;
const say = (p: StrumPattern) => p.strokes.join(', ');

/**
 * The pattern as a row of counts, the count under each stroke. A rest is a hollow ghost slot that
 * never animates; the slot the click is on fills amber; played slots keep a tint baseline; with
 * `quietUp` the up strokes already passed go hollow red, the ones the mic didn't hear.
 * `huge` is the desktop stage: the thing you play is the largest object on screen.
 */
export function StrumRow({ pattern, now, big, small, huge, quietUp }: { pattern: StrumPattern; now: number; big?: boolean; small?: boolean; huge?: boolean; quietUp?: boolean }) {
  const cols = pattern.strokes.length / pattern.group;
  // Twelve slots don't fit a phone's width: each half of the bar takes a row until there is room for one.
  const long = pattern.strokes.length > 8;
  const tmpl = Array.from({ length: cols }, () => `repeat(${pattern.group},minmax(0,1fr))`).join(' 10px ');
  const h = huge ? 'h-(--pattern-slot-desk) text-display-s' : small ? 'h-9 text-callout' : big ? 'h-14 text-title2' : 'h-12 text-title3';
  const cells: ReactNode[] = [];
  pattern.strokes.forEach((stroke, i) => {
    if (i && i % pattern.group === 0) cells.push(<span key={`g${i}`} aria-hidden className={`mx-auto my-2 w-0.5 rounded-full bg-label3 ${long ? 'hidden @lg:block' : ''}`} />);
    const ghost = stroke === 'rest';
    const isNow = i === now;
    const played = i < now && !ghost;
    const missed = quietUp && stroke === 'up' && i < now;
    const look = ghost
      ? 'bg-transparent text-label3 ring-1 ring-sep'
      : isNow
        ? 'bg-tint text-on-tint'
        : missed
          ? 'border-2 border-dashed border-bad bg-transparent text-bad'
          : huge
            ? played
              ? 'is-played bg-transparent text-label2 ring-1 ring-sep'
              : 'bg-cell2 text-label ring-1 ring-sep'
            : played
              ? 'is-played bg-cell2 text-label2'
              : 'bg-cell text-label ring-1 ring-sep';
    cells.push(
      <div key={i} className={`num flex flex-col items-center justify-center rounded-xl leading-none font-bold ${h} ${look}`}>
        <span>{ARROW[stroke] || '·'}</span>
        {!small && <span className={`${huge ? 'mt-2 text-callout' : big ? 'mt-0.5 text-footnote' : 'mt-0.5 text-caption'} font-semibold ${isNow ? '' : ghost ? 'text-label3' : 'text-label2'}`}>{pattern.counts[i]}</span>}
      </div>,
    );
  });
  return (
    <div className="@container" role="img" aria-label={`${pattern.name}: ${say(pattern)}`}>
      <div className={`grid ${huge ? 'gap-2.5' : 'gap-1.5'} ${long ? 'grid-cols-6 @lg:grid-cols-(--slots)' : 'grid-cols-(--slots)'}`} style={{ '--slots': tmpl } as CSSProperties}>
        {cells}
      </div>
    </div>
  );
}
