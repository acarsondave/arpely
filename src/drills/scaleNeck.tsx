import { memo, type ReactNode } from 'react';
import { STRINGS } from './finderQuiz';
import { isRoot, positionRun, scaleName, spotName, type Mark, type ScaleConfig, type Spot } from './scales';

/* The Scales neck: frets around the position, high e on top, a dot per note. */

type DotTone = 'root' | 'tone' | 'done' | 'next' | 'skip' | 'miss';
export type NeckDot = { s: number; f: number; label: string; tone: DotTone };

const LOOK: Record<DotTone, string> = {
  root: 'bg-tint text-on-tint',
  tone: 'bg-cell2 text-label2',
  done: 'bg-ok text-canvas',
  next: 'b7-wait bg-cell text-label',
  // Dashed and struck dots carry their meaning in a thin line, so both take text-strength colours, on a solid fill that hides the string.
  skip: 'border-2 border-dashed border-tint-text bg-[color-mix(in_oklab,var(--tint)_12%,var(--cell))] text-tint-text',
  miss: 'fx-pop bg-[color-mix(in_oklab,var(--bad)_15%,var(--cell))] text-label line-through decoration-bad decoration-2',
};
/** Six frets shown: one under the box (its stretch), the box's four, one over. */
const SPAN = 6;
const INLAYS = [3, 5, 7, 9, 12];

/** The frets drawn for a box starting at `lo`. */
const neckFrom = (lo: number) => Math.max(0, lo - 1);

/** The position's notes as dots: the root lit, the rest plain; a run's marks colour them over. */
export function positionDots(c: Pick<ScaleConfig, 'scale' | 'key' | 'position'>): NeckDot[] {
  return positionRun(c).spots.map((x) => ({ s: x.s, f: x.f, label: spotName(x), tone: isRoot(c, x.midi) ? 'root' : 'tone' }));
}

/** A dot for one note of a run, by its mark and whether it's the one asked next. */
export function runDot(c: Pick<ScaleConfig, 'key'>, x: Spot, mark: Mark, next: boolean): NeckDot {
  const tone: DotTone = mark === 'ok' || mark === 'late' ? 'done' : mark === 'skip' ? 'skip' : next ? 'next' : isRoot(c, x.midi) ? 'root' : 'tone';
  return { s: x.s, f: x.f, label: spotName(x), tone };
}

/**
 * A wrong note struck on the neck where it was most likely played: in view, on the string nearest the
 * one asked. Pitch can't say which string it was, so this is a guess; the pill names the note either way.
 */
export function missDot(c: Pick<ScaleConfig, 'scale' | 'key' | 'position'>, want: Spot, midi: number, label: string): NeckDot | null {
  const lo = neckFrom(positionRun(c).lo);
  const near = STRINGS.map((str, s) => ({ s, f: midi - str.midi }))
    .filter((x) => x.f >= lo && x.f < lo + SPAN)
    .sort((a, b) => Math.abs(a.s - want.s) - Math.abs(b.s - want.s))[0];
  return near ? { ...near, label, tone: 'miss' } : null;
}

/**
 * The neck both drills draw (Play back's "Show me", the Scales run): frets `lo` to `lo + SPAN - 1`, high e on
 * top, and whatever `dot` puts at a string and fret. `span` draws more frets; past six only the inlay frets are
 * numbered. `snug` lowers the rows in a short window; `phone` lowers them on the shortest phones instead, and again on a flat one; `all` does both;
 * `tab` has them follow a phone's height, which the neck then shares with a tab.
 */
export function Neck({ lo, label, dot, span = SPAN, snug }: { lo: number; label: string; dot: (s: number, f: number) => ReactNode; span?: number; snug?: boolean | 'phone' | 'all' | 'tab' }) {
  const cols = { gridTemplateColumns: `repeat(${span}, minmax(0,1fr))` };
  const row = snug === 'tab' ? 'h-[clamp(--spacing(5.5),3.75dvh,--spacing(9))] sideways:h-7 flat-phone:h-5.5 lg:h-9' : `h-9 ${typeof snug === 'string' ? 'tiny-phone:h-7 flat-phone:h-5.5' : ''}`;
  return (
    <div className={`rounded-panel bg-cell px-3 pt-3 pb-2 ${typeof snug === 'string' ? 'flat-phone:pt-1.5 flat-phone:pb-1' : ''} ${snug === 'tab' ? 'compact-phone:pt-1.5 compact-phone:pb-1' : ''}`} role="img" aria-label={label}>
      {STRINGS.map((str, s) => (
        <div key={s} className={`relative flex items-center ${row} ${snug && snug !== 'phone' ? 'short-desk:h-6.5' : ''}`}>
          <span className="w-5 shrink-0 text-center text-footnote font-bold text-label2" aria-hidden>
            {s ? str.name : 'e'}
          </span>
          <div className="relative grid h-full flex-1" style={cols}>
            <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-label3" aria-hidden />
            {Array.from({ length: span }, (_, i) => (
              <span key={i} className={`relative grid place-items-center ${i ? 'border-l-2 border-label3-graphic' : ''}`}>
                {dot(s, lo + i)}
              </span>
            ))}
          </div>
        </div>
      ))}
      <div className="mt-1 ml-5 grid text-center text-footnote text-label2" style={cols} aria-hidden>
        {Array.from({ length: span }, (_, i) => (
          <span key={i} className={INLAYS.includes(lo + i) ? 'font-bold text-label' : ''}>
            {(span <= SPAN || INLAYS.includes(lo + i)) && lo + i}
          </span>
        ))}
      </div>
    </div>
  );
}

type NeckProps = { cfg: Pick<ScaleConfig, 'scale' | 'key' | 'position'>; dots: readonly NeckDot[]; snug?: boolean | 'phone' };
const sameDot = (a: NeckDot, b: NeckDot | undefined) => !!b && a.s === b.s && a.f === b.f && a.tone === b.tone && a.label === b.label;

/** The Scales neck. Memoised by content: the drill re-renders on every clock tick and rebuilds its dots. */
export const ScaleNeck = memo(
  function ScaleNeck({ cfg, dots, snug }: NeckProps) {
    const box = positionRun(cfg).lo;
    return (
      <Neck
        lo={neckFrom(box)}
        snug={snug}
        label={`${scaleName(cfg)}, position ${cfg.position}, at fret ${box}`}
        dot={(s, f) => {
          // A wrong note is drawn over the note it replaced, so a miss wins the spot.
          const here = dots.filter((x) => x.s === s && x.f === f);
          const d = here.find((x) => x.tone === 'miss') ?? here[0];
          return d && <span className={`relative grid size-8 place-items-center rounded-full text-footnote font-bold ${snug === 'phone' ? 'tiny-phone:size-6.5 flat-phone:size-5' : snug ? 'short-desk:size-6' : ''} ${LOOK[d.tone]}`}>{d.label}</span>;
        }}
      />
    );
  },
  (a: NeckProps, b: NeckProps) =>
    a.cfg.scale === b.cfg.scale && a.cfg.key === b.cfg.key && a.cfg.position === b.cfg.position && a.dots.length === b.dots.length && a.dots.every((d, i) => sameDot(d, b.dots[i])),
);
