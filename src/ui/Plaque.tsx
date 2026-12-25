/* Plaques: drawn art for a moment a screen carries on its own (a new best, every string in tune, an empty
   routine, a camera that failed). The award medals' guitar pick, struck in the enamel of one state colour
   instead of metal, so the art reads as one family with the medals without looking like an award. */
import { useId, type ReactNode } from 'react';
import './art.css';

/** Guitar pick, 100×112: wide shoulders, round point. Starts at top centre and runs clockwise. */
export const PICK = 'M50 4C77 4 96 14 96 37C96 62 71 91 57 105.5C53.2 109.4 46.8 109.4 43 105.5C29 91 4 62 4 37C4 14 23 4 50 4Z';
/** The face sunk into the rim, and where an emblem on the 40×40 grid sits on it. */
export const FACE = 'translate(50 48) scale(.8) translate(-50 -48)';
export const EMBLEM_AT = 'translate(27 22) scale(1.15)';
const EMBLEM_SMALL = 'translate(24 19) scale(1.3)';
export const STROKE = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export type PlaqueArt = 'best' | 'tuned' | 'empty' | 'camera' | 'stopped';
const TONE: Record<PlaqueArt, 'tint' | 'ok' | 'off' | 'bad'> = { best: 'tint', tuned: 'ok', empty: 'off', camera: 'bad', stopped: 'bad' };

const body = 'M4 14Q4 11 7 11H11.2L13.6 6.8H24.4L26.8 11H31Q34 11 34 14V30Q34 33 31 33H7Q4 33 4 30Z';
/** Emblems on the medals' 40×40 grid. `f` fills the parts that are solid enamel rather than line. */
const EMBLEM: Record<PlaqueArt, (f: string) => ReactNode> = {
  // Past your last best: the arrow rising through the mark the old number set.
  best: () => <><path d="M5 25H35M5 21.5V28.5M35 21.5V28.5" strokeWidth={2.2} /><path d="M20 36V6.5" strokeWidth={3.4} /><path d="M11.5 15L20 6.5L28.5 15" strokeWidth={3.4} /></>,
  // In tune: a tuning fork, ringing.
  tuned: () => <><path d="M14.5 3.5V17Q14.5 24 20 24Q25.5 24 25.5 17V3.5" strokeWidth={3.2} /><path d="M20 24V37.5" strokeWidth={3.6} /><path d="M8.5 7Q6 11 8.5 15M31.5 7Q34 11 31.5 15" strokeWidth={2.2} /><path d="M4 5Q0.5 11 4 17M36 5Q39.5 11 36 17" strokeWidth={1.8} opacity={0.6} /></>,
  // Nothing on the stand: a music stand holding a blank sheet.
  empty: () => <><path d="M9 4.5H31Q32 4.5 32 5.5V22H8V5.5Q8 4.5 9 4.5Z" strokeWidth={2.8} /><path d="M4.5 22.5H35.5" strokeWidth={3.6} /><path d="M20 23V35" strokeWidth={3} /><path d="M11 38.5L20 34.5L29 38.5" strokeWidth={3} /></>,
  // The camera didn't open: struck through, the cut kept clear of the body.
  camera: (f) => <><path d={body} strokeWidth={3.2} /><circle cx={19} cy={21.5} r={6} strokeWidth={3.2} /><circle cx={29} cy={16} r={1.7} fill={f} stroke="none" /><path d="M5 4L35 37" stroke="var(--pl-cut)" strokeWidth={8.5} /><path d="M5 4L35 37" strokeWidth={3.8} /></>,
  // Filming stopped part way: the camera carrying a warning where the lens was, big enough to read at 40px.
  stopped: (f) => <><path d={body} strokeWidth={3.2} /><path d="M19 15.5V23" strokeWidth={4.2} /><circle cx={19} cy={28.4} r={2.4} fill={f} stroke="none" /></>,
};

/** One plaque, `size` wide and 112/100 as tall. Decorative: the line beside it says what happened. */
export function Plaque({ art, size, className = '' }: { art: PlaqueArt; size: number; className?: string }) {
  const u = useId().replace(/:/g, '');
  const tone = TONE[art];
  const lit = tone !== 'off';
  const glyph = EMBLEM[art];
  return (
    <svg viewBox="0 0 100 112" width={size} height={size * 1.12} aria-hidden className={`pl pl-${tone} ${lit ? 'pl-lit' : ''} shrink-0 overflow-visible ${className}`}>
      <defs>
        <linearGradient id={`r${u}`} x1="10" y1="4" x2="90" y2="108" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="var(--pl-rim0)" /><stop offset="1" stopColor="var(--pl-rim1)" /></linearGradient>
        <linearGradient id={`f${u}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--pl-face0)" /><stop offset="1" stopColor="var(--pl-face1)" /></linearGradient>
        <linearGradient id={`e${u}`} x1="0" y1="0" x2="0" y2="40" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="var(--pl-emb0)" /><stop offset="1" stopColor="var(--pl-emb1)" /></linearGradient>
        <radialGradient id={`s${u}`} cx="34" cy="18" r="58" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="var(--aw-white)" stopOpacity={lit ? 0.3 : 0.16} /><stop offset="1" stopColor="var(--aw-white)" stopOpacity="0" /></radialGradient>
      </defs>
      <path d={PICK} fill={`url(#r${u})`} className="pl-drop" />
      <path d={PICK} transform={FACE} fill={`url(#f${u})`} />
      <path d={PICK} transform={FACE} fill="none" stroke="var(--pl-groove)" strokeWidth={2.6} />
      <path d={PICK} transform="translate(50 48) scale(.835) translate(-50 -48)" fill="none" stroke="var(--pl-bevel)" strokeWidth={1} opacity={lit ? 1 : 0.5} />
      {/* At a notice-row size the emblem grows into the face's spare point so its cut and marks survive. */}
      <g transform={size <= 48 ? EMBLEM_SMALL : EMBLEM_AT} strokeWidth={3} {...STROKE}>
        {/* Struck relief as on the medals: shadow down-right, light up-left; the quiet plaque is embossed instead. */}
        <g stroke="var(--pl-shade)" transform={`translate(${lit ? 0.6 : 0} ${lit ? 1.2 : 0.9})`}>{glyph('var(--pl-shade)')}</g>
        {lit && <g stroke="var(--pl-light)" transform="translate(-.45 -.6)">{glyph('var(--pl-light)')}</g>}
        <g stroke={`url(#e${u})`}>{glyph(`url(#e${u})`)}</g>
      </g>
      <path d={PICK} fill={`url(#s${u})`} pointerEvents="none" />
    </svg>
  );
}
