import type { ReactNode } from 'react';
import { StageName, stageGlyph } from './StageRow';

/** What the drill just heard: nothing yet, the target, or something else. The target itself never reacts to a miss. */
export type Fx = 'listening' | 'heard' | 'wrong';

/** A longer name takes a smaller share of the phone's glyph size, so "Am" and "Fmaj7" leave the count its room. */
const share = (name: string) => (name.length === 2 ? 0.5 : 0.32);

/**
 * The chord, note or beat a drill asks for, with its verdict (`children`) on a phone. The row keeps one height whatever
 * the name, so C to Am shifts nothing. A one-letter name has the verdict beside it; a longer one has it underneath, in a
 * slot held open while empty, because side by side they push a two-digit count off the screen.
 * On the desktop stage (`ring` given) it is sized for the drill's widest name, and the stage places the verdict.
 */
export function DrillGlyph({ target, label, fx, ring, children }: { target: string; label: string; fx: Fx; ring?: readonly string[]; children?: ReactNode }) {
  const long = target.length > 1;
  const glyph = (
    <span role="img" aria-label={label} data-fx={fx === 'wrong' ? undefined : fx} className="fx-target leading-none" style={{ fontSize: ring ? stageGlyph(ring) : long ? `calc(var(--glyph-drill) * ${share(target)})` : 'var(--glyph-drill-letter)', fontWeight: 700, lineHeight: 0.82 }}>
      {ring ? <StageName name={target} /> : target}
    </span>
  );
  if (ring) return glyph;
  return (
    <div className={`flex h-[calc(var(--glyph-drill)*0.82)] leading-none ${long ? 'flex-col items-start justify-center gap-2 tiny-phone:gap-1' : 'items-center gap-3'}`}>
      {glyph}
      <div className={long ? 'h-10' : 'contents'}>{children}</div>
    </div>
  );
}
