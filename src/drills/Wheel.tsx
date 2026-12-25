import { CIRCLE, NATURALS } from './circleQuiz';

/** Learned so far: the naturals, solid on the circle; the rest faint. */
const SO_FAR = new Set<string>(NATURALS);

/**
 * The note circle: twelve steps in a loop, the notes learned so far solid. `hi` lights notes;
 * `arc` draws the step from the question's note to the answer, the way round the question goes.
 */
export function Wheel({ size, hi = [], arc, label }: { size: number; hi?: string[]; arc?: { from: number; to: number; dir: 1 | -1 }; label?: string }) {
  // A smaller wheel wears smaller notes, so neighbours never touch.
  const [note, inset] = size < 160 ? ['size-7', 16] : size < 200 ? ['size-8', 18] : ['size-10', 26];
  const r = size / 2 - inset;
  const at = (i: number) => (i / 12) * 2 * Math.PI - Math.PI / 2;
  const p = (a: number) => `${size / 2 + r * Math.cos(a)} ${size / 2 + r * Math.sin(a)}`;
  let path: string | null = null;
  if (arc) {
    // Drawn clockwise from the earlier note so the sweep flag stays 1; "before" questions start at the answer.
    const [a, b] = arc.dir === 1 ? [arc.from, arc.to] : [arc.to, arc.from];
    const span = (b - a + 12) % 12;
    path = `M ${p(at(a))} A ${r} ${r} 0 ${span > 6 ? 1 : 0} 1 ${p(at(a + span))}`;
  }
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label ?? `Note circle. Notes so far: ${[...SO_FAR].join(', ')}`}>
      <svg width={size} height={size} className="absolute inset-0" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--cell2)" strokeWidth={6} />
        {path && <path d={path} fill="none" stroke="var(--tint)" strokeWidth={6} strokeLinecap="round" />}
      </svg>
      {CIRCLE.map((n, i) => {
        const on = SO_FAR.has(n);
        const lit = hi.includes(n);
        return (
          <span
            key={n}
            aria-hidden
            className={`absolute grid ${note} -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-callout font-bold ${lit ? 'bg-tint text-on-tint' : on ? 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)]' : 'bg-canvas text-label3'}`}
            style={{ left: size / 2 + r * Math.cos(at(i)), top: size / 2 + r * Math.sin(at(i)) }}
          >
            {n}
          </span>
        );
      })}
    </div>
  );
}
