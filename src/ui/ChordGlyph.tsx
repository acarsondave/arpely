import { hasChord, shapeOf } from './Chord';

/* A chord drawn small enough to sit in a chip: three frets, the dots and the open strings, no finger numbers. Sized for
   about 26px wide, where the full Chord diagram's x/o marks and numbers turn to noise. Strokes are in CSS pixels at that size. */
const W = 26;
const H = 30;
const X0 = 3;
const X1 = 23;
const NUT = 7;
const FRET = 7.6;
const FRETS = 3; // Every drill shape sits in frets 1-3; a higher dot is not drawn.

const sx = (s: number) => X0 + (s * (X1 - X0)) / 5;

export function Glyph({ shape, width }: { shape: string; width: number }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={width} height={(width * H) / W} aria-hidden className="block shrink-0 overflow-visible">
      <rect x={X0 - 0.5} y={NUT - 2} width={X1 - X0 + 1} height={2.2} rx={0.8} fill="var(--label)" />
      {Array.from({ length: FRETS }, (_, i) => (
        <line key={i} x1={X0} x2={X1} y1={NUT + (i + 1) * FRET} y2={NUT + (i + 1) * FRET} stroke="var(--label3-graphic)" strokeWidth={1} />
      ))}
      {[...shape].map((c, s) => (
        // A muted string fades instead of carrying an ✕, which would be a smudge at this size.
        <line key={s} x1={sx(s)} x2={sx(s)} y1={NUT} y2={NUT + FRETS * FRET} stroke="var(--label2)" strokeWidth={1} opacity={c === 'x' ? 0.35 : 1} />
      ))}
      {[...shape].map((c, s) =>
        c === '0' ? (
          <circle key={s} cx={sx(s)} cy={NUT - 4.6} r={1.7} fill="none" stroke="var(--label2)" strokeWidth={1.2} />
        ) : c !== 'x' && +c <= FRETS ? (
          <circle key={s} cx={sx(s)} cy={NUT + (+c - 0.5) * FRET} r={2.1} fill="var(--tint)" />
        ) : null,
      )}
    </svg>
  );
}

/**
 * The routine's chords as small diagrams beside their names: what to play reads at a glance, without opening a drill.
 * One 36px row that wraps only when the chords outgrow a narrow hero (five chords, or three at 320px).
 * A chord with no drawing keeps a name-only tile, so a custom routine never loses a chord.
 */
export function ChordTiles({ names }: { names: readonly string[] }) {
  return (
    <div role="img" className="flex flex-wrap gap-1.5" aria-label={`Chords: ${names.join(', ')}`}>
      {names.map((n) => {
        const shape = hasChord(n) ? shapeOf(n) : undefined;
        return (
          <span key={n} className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-cell2 pr-2.5 pl-2 text-subhead font-bold leading-none">
            {shape && <Glyph shape={shape} width={22} />}
            {n}
          </span>
        );
      })}
    </div>
  );
}
