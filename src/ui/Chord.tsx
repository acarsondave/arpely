import { memo, useId } from 'react';
import { DRILL_SHAPES, firstFret, FRETS, fretted, SHAPES } from '../store/chords';
import { arrows, chordFix, DOT, STROKE, type Point } from './chordFix';

const W = 120;
const H = 150;
const LEFT = 20;
const RIGHT = 100;
const TOP = 36;
const FRET_H = 22;
const RIM = 1.2;
const HEAD_W = STROKE * 3.6;
const sx = (s: number) => LEFT + (s * (RIGHT - LEFT)) / 5;
/** Where a string's fret sits, or its open or muted mark, on a diagram whose first row is fret `base`. */
const place = (base: number) => (s: number, fret: string): Point => [sx(s), fretted(fret) ? TOP + (+fret - base + 0.5) * FRET_H : TOP - 13];

/** Memoised: finding the way round takes milliseconds, and a live drill redraws its card on every tick. */
const Arrows = memo(function Arrows({ shape, fing, heard, heardFing, base, head }: { shape: string; fing: string; heard: string; heardFing: string; base: number; head: string }) {
  const hand = chordFix([shape, fing], [heard, heardFing]);
  const paths = arrows(shape, heard, hand, place(base)).map((a) => a.path);
  return (
    <g fill="none">
      {/* A rim of card round each arrow, so a head beside a dot of the same red still reads as a head. */}
      {paths.map((d) => <path key={`rim${d}`} d={d} stroke="var(--cell)" strokeWidth={STROKE + 2 * RIM} markerEnd={`url(#${head}rim)`} />)}
      {paths.map((d) => <path key={d} d={d} stroke="var(--bad)" strokeWidth={STROKE} strokeLinecap="round" markerEnd={`url(#${head})`} />)}
    </g>
  );
});

/** Whether a drill can use this chord. Songs draw more shapes than the detector can check (store/chords.ts). */
export const hasChord = (name: string) => Object.hasOwn(DRILL_SHAPES, name);
/** A chord's shape, strings 6 to 1, for playing or drawing it; undefined when there's none. */
export const shapeOf = (name: string): string | undefined => SHAPES[name]?.[0];

/**
 * A chord diagram: four frets from the nut, one dot per fretted string with its finger. Decorative; the name beside it is the label.
 * Inside `data-fx="heard"` the dots light. `played` (a wrong strum) draws the fix without text (docs/DESIGN.md §6): fingers that
 * are right stay tint, the misplaced one sits where it is in --bad, a dashed ghost marks where it goes, an arrow joins the two.
 * `flag` (a close strum's tip) draws the strings to fix in tint, not red: a nudge, the chord may still count. A string to mute
 * gets its ✕ in tint; a string to check gets its line, and its open ring when it has one.
 */
export function Chord({ name, width = 120, fit = false, fingers = true, dim = false, played, flag }: { name: string; width?: number; fit?: boolean; fingers?: boolean; dim?: boolean; played?: string; flag?: { strings: readonly number[]; fix: 'mute' | 'check' } }) {
  const uid = useId().replace(/:/g, '');
  const [shape, fing] = SHAPES[name] ?? [];
  if (!shape || !fing) return null;
  const [heard, heardFing = ''] = (played && SHAPES[played]) || [];
  const base = firstFret(shape);
  const at = place(base);
  const { misses, strays, moves } = heard ? chordFix([shape, fing], [heard, heardFing]) : { misses: [], strays: [], moves: [] };
  // The spoken half of the picture: the first finger to move, else one to add, else one to lift.
  const [go, put, up] = [moves[0]?.to, misses[0], strays[0]];
  const spot = (s: number) => `string ${6 - s}, fret ${shape[s]}`;
  const fix = go !== undefined ? `. Move finger ${fing[go]} to ${spot(go)}` : put !== undefined ? `. Put finger ${fing[put]} on ${spot(put)}` : up !== undefined ? `. Lift finger ${heardFing[up]}` : '';
  const num = (x: number, y: number, n: string, fill: string) => (
    <text x={x} y={y + 4} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={fill} pointerEvents="none">
      {n}
    </text>
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={fit ? undefined : width} height={fit ? undefined : (width * H) / W} role="img" aria-label={`${name} chord: ${shape}${fix}`} className={`block overflow-visible ${fit ? 'chord-fit' : ''} ${dim ? 'opacity-55' : ''}`}>
      {moves.length > 0 && (
        <defs>
          {['', 'rim'].map((rim) => (
            <marker key={rim} id={`arw${uid}${rim}`} viewBox="0 0 10 10" refX="6" refY="5" markerUnits="userSpaceOnUse" markerWidth={HEAD_W} markerHeight={HEAD_W} orient="auto" overflow="visible">
              <path d="M1 1 L9 5 L1 9 Z" fill={rim ? 'var(--cell)' : 'var(--bad)'} stroke={rim ? 'var(--cell)' : undefined} strokeWidth={rim ? (20 * RIM) / HEAD_W : 0} strokeLinejoin="round" />
            </marker>
          ))}
        </defs>
      )}
      {base === 1 ? (
        <rect x={LEFT - 1} y={TOP - 3} width={RIGHT - LEFT + 2} height={4} rx={1.5} fill="var(--label)" />
      ) : (
        <>
          {/* Up the neck there's no nut: a plain fret line, and the first row's fret beside it. */}
          <line x1={LEFT} x2={RIGHT} y1={TOP} y2={TOP} stroke="var(--sep)" strokeWidth={1.2} />
          <text x={LEFT - 13} y={at(0, `${base}`)[1] + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="var(--label2)">
            {base}
          </text>
        </>
      )}
      {Array.from({ length: FRETS }, (_, i) => (
        <line key={i} x1={LEFT} x2={RIGHT} y1={TOP + (i + 1) * FRET_H} y2={TOP + (i + 1) * FRET_H} stroke="var(--sep)" strokeWidth={1.2} />
      ))}
      {Array.from({ length: 6 }, (_, s) => (
        <line key={s} x1={sx(s)} x2={sx(s)} y1={TOP} y2={TOP + FRETS * FRET_H} stroke="var(--label3-graphic)" strokeWidth={s < 3 ? 1.6 - s * 0.15 : 1.1} />
      ))}
      {flag?.fix === 'check' && flag.strings.map((s) => <line key={`f${s}`} className="chord-flag" x1={sx(s)} x2={sx(s)} y1={TOP} y2={TOP + FRETS * FRET_H} stroke="var(--tint)" strokeWidth={2.6} />)}
      {/* A string to mute that the shape lets ring still gets its tint ✕, in place of its open ring. */}
      {flag?.fix === 'mute' && flag.strings.map((s) => shape[s] !== 'x' && <path key={`f${s}`} className="chord-flag" d={`M${sx(s) - 4} ${TOP - 17} l8 8 m0 -8 l-8 8`} stroke="var(--tint)" strokeWidth={2.6} strokeLinecap="round" fill="none" />)}
      {[...shape].map((c, s) => {
        const flagged = flag?.strings.includes(s);
        if (c === 'x') return <path key={flagged ? `f${s}` : s} className={flagged ? 'chord-flag' : undefined} d={`M${sx(s) - 4} ${TOP - 17} l8 8 m0 -8 l-8 8`} stroke={flagged ? 'var(--tint)' : 'var(--label2)'} strokeWidth={flagged ? 2.6 : 1.8} strokeLinecap="round" fill="none" />;
        if (c === '0' && flag?.fix === 'mute' && flagged) return null;
        if (c === '0') return <circle key={flagged ? `f${s}` : s} className={flagged ? 'chord-flag' : undefined} cx={sx(s)} cy={TOP - 13} r={4.2} fill="none" stroke={flagged ? 'var(--tint)' : 'var(--label2)'} strokeWidth={flagged ? 2.4 : 1.7} />;
        const cy = at(s, c)[1];
        if (misses.includes(s)) {
          return (
            <g key={s} className="chord-ghost">
              <circle cx={sx(s)} cy={cy} r={DOT - 0.8} fill="color-mix(in oklab, var(--tint) 14%, transparent)" stroke="var(--tint)" strokeWidth={2} strokeDasharray="3.4 2.4" />
              {fingers && fing[s] !== '-' && num(sx(s), cy, fing.charAt(s), 'var(--tint-text)')}
            </g>
          );
        }
        return (
          <g key={s}>
            <circle className="chord-dot" cx={sx(s)} cy={cy} r={DOT} fill="var(--tint)" />
            {fingers && fing[s] !== '-' && num(sx(s), cy, fing.charAt(s), 'var(--on-tint)')}
          </g>
        );
      })}
      {heard &&
        strays.map((s) => {
          const [x, y] = at(s, heard.charAt(s));
          return (
            <g key={`s${s}`}>
              <circle cx={x} cy={y} r={DOT} fill="var(--bad)" />
              {fingers && num(x, y, heardFing.charAt(s), 'var(--knob)')}
            </g>
          );
        })}
      {heard && <Arrows shape={shape} fing={fing} heard={heard} heardFing={heardFing} base={base} head={`arw${uid}`} />}
    </svg>
  );
}
