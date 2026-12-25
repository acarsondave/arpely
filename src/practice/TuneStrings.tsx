import type { CSSProperties } from 'react';
import { OFF_BY, offWords, type stringNames } from './tuneCheck';

/** The needle's travel: ±50 cents reach the ends of its 40px track, less its own 3px half height (17/50). */
const NEEDLE_PX_PER_CENT = 0.34;
const NEEDLE_REACH = 50;

/** The tuning check's six strings, low E first: each one's needle and cents once measured, a ring on the one asked for (`at`). */
export function TuneStrings({ names, cents, at }: { names: ReturnType<typeof stringNames>; cents: readonly (number | null)[]; at: number }) {
  return (
    <ol className="grid grid-cols-6 gap-1.5" aria-label="Strings">
      {names.map(({ chip, said: name }, i) => {
        const c = cents[i] ?? null;
        const bad = c !== null && Math.abs(c) > OFF_BY;
        const shift = Math.max(-NEEDLE_REACH, Math.min(NEEDLE_REACH, c ?? 0)) * -NEEDLE_PX_PER_CENT;
        return (
          <li key={i} className={`flex flex-col items-center gap-2 rounded-card bg-cell py-3 ${i === at ? 'b7-ring' : ''}`} aria-label={`${name}: ${c === null ? 'not yet' : bad ? offWords(c) : 'in tune'}`}>
            <span className={`text-title3 font-bold ${c === null ? 'text-label3' : 'text-label'}`}>{chip}</span>
            <span className="relative h-10 w-1.5 rounded-full bg-cell2" aria-hidden>
              <span className="absolute inset-x-0 top-1/2 h-px bg-label3-graphic" />
              {c !== null && <span className={`b7-needle absolute -inset-x-1 top-1/2 h-1.5 -translate-y-1/2 rounded-full ${bad ? 'bg-tint' : 'bg-ok'}`} style={{ '--c': `${shift}px` } as CSSProperties} />}
            </span>
            <span className={`num text-footnote font-semibold ${c === null ? 'text-label3' : bad ? 'text-tint-text' : 'text-ok'}`}>{c === null ? '·' : c > 0 ? `+${c}` : c}</span>
          </li>
        );
      })}
    </ol>
  );
}
