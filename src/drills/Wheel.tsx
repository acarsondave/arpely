import type { ReactNode } from 'react';
import { namesAt, NOTES } from './circleQuiz';

const PLACES = Array.from({ length: NOTES }, (_, i) => i);

/**
 * The note circle: twelve places in a loop, C at the top. On its own it is the picture to learn, every note by both its
 * names. With `shown` it is a question: those places are named and the rest are blank. `arc` draws the step from the
 * question's note to the answer, the way round it goes. Children sit in the middle.
 */
export function Wheel({ size, shown, arc, label, children }: { size: number; shown?: Partial<Record<number, string>>; arc?: { from: number; to: number; dir: 1 | -1 }; label: string; children?: ReactNode }) {
  // A smaller wheel wears smaller notes, so neighbours never touch.
  const [note, inset] = size < 200 ? ['size-7', 15] : size < 320 ? ['size-10', 21] : ['size-16', 34];
  const r = size / 2 - inset;
  const at = (i: number) => (i / NOTES) * 2 * Math.PI - Math.PI / 2;
  const p = (a: number) => `${size / 2 + r * Math.cos(a)} ${size / 2 + r * Math.sin(a)}`;
  let path: string | null = null;
  if (arc) {
    // Drawn clockwise from the earlier note so the sweep flag stays 1; a question that goes back starts at its answer.
    const [a, b] = arc.dir === 1 ? [arc.from, arc.to] : [arc.to, arc.from];
    path = `M ${p(at(a))} A ${r} ${r} 0 0 1 ${p(at(a + ((b - a + NOTES) % NOTES)))}`;
  }
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div role="img" aria-label={label}>
        <svg width={size} height={size} className="absolute inset-0" aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--cell2)" strokeWidth={6} />
          {path && <path d={path} fill="none" stroke="var(--tint)" strokeWidth={6} strokeLinecap="round" />}
        </svg>
        {PLACES.map((i) => {
          const names = shown ? [shown[i] ?? ''] : namesAt(i);
          const lit = shown?.[i] !== undefined;
          const look = lit ? 'bg-tint text-on-tint' : shown || names.length > 1 ? 'bg-canvas text-label2 shadow-[inset_0_0_0_1px_var(--sep)]' : 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)]';
          const type = size < 320 ? (names.length > 1 ? 'text-footnote leading-none' : 'text-callout') : names.length > 1 ? 'text-body leading-tight' : 'text-title2';
          return (
            <span key={i} aria-hidden data-place={i} className={`absolute grid ${note} -translate-x-1/2 -translate-y-1/2 place-content-center rounded-full text-center font-bold ${type} ${look}`} style={{ left: size / 2 + r * Math.cos(at(i)), top: size / 2 + r * Math.sin(at(i)) }}>
              {names.map((n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          );
        })}
      </div>
      {children && <div className="absolute inset-0 grid place-content-center justify-items-center text-center">{children}</div>}
    </div>
  );
}
