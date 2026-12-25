/* Award badges: one medal family. A guitar-pick medal (the brand's own shape) in tier metal, an
   enamel face, and an engraved emblem drawn for each award. Tier reads from the metal at a glance:
   bronze, silver, gold. Locked = the same form embossed in the surface colour, with progress drawn
   round the rim in the tier's metal. Pure SVG, no raster: 2.6 KB JS + 1.1 KB CSS gzip for the family. */
import { useId, type ReactNode } from 'react';
import type { AwardId } from './awards';
import { EMBLEM_AT, FACE, PICK, STROKE as E } from '../ui/Plaque';
// The unlit surface and --aw-white live with the plaques; import them here too so medals never depend on Plaque's side effect.
import '../ui/art.css';

export type Tier = 'bronze' | 'silver' | 'gold';
export type BadgeState = 'earned' | 'new' | 'progress' | 'locked' | 'hidden';

/** Fixed tier per award, by how much playing it takes. Ladders: habit, days, changes. */
export const TIER: Record<AwardId, Tier> = {
  first: 'bronze', week: 'silver', month: 'gold',
  fifty: 'silver', hundred: 'gold',
  beat: 'bronze', gate: 'silver', pairs: 'gold',
  back: 'bronze', hour: 'silver', open: 'gold',
};
/** The next rung up the same ladder, for the detail sheet. */
export const NEXT_RUNG: Partial<Record<AwardId, AwardId>> = { first: 'week', week: 'month', fifty: 'hundred', beat: 'gate', gate: 'pairs' };
export const TIER_NAME: Record<Tier, string> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

// rim (4 stops, light catching the top-left edge), face (top, bottom), emblem metal (top, bottom); values in awards.css
const metal = (t: Tier) => ({
  rim: [0, 1, 2, 3].map((i) => `var(--aw-${t}-rim${i})`),
  face: [`var(--aw-${t}-face0)`, `var(--aw-${t}-face1)`],
  emb: [`var(--aw-${t}-emb0)`, `var(--aw-${t}-emb1)`],
  ring: `var(--aw-ring-${t})`,
});

/** Emblems on a 40×40 grid. `f` marks parts that are solid metal rather than line. */
const EMBLEM: Record<AwardId | 'hidden', (f: string) => ReactNode> = {
  // First one down: one note, the first.
  first: (f) => <><ellipse cx={13.5} cy={31} rx={7} ry={5.4} transform="rotate(-22 13.5 31)" fill={f} stroke="none" /><path d="M19.6 29.5V5" strokeWidth={3.4} /><path d="M19.6 5C21.5 11.5 30.5 12.5 30.5 21.5" strokeWidth={3.4} /></>,
  // Beat your own number: metronome, pendulum swung past its mark.
  beat: (f) => <><path d="M11.5 35.5L16.6 5.8Q20 3.6 23.4 5.8L28.5 35.5Z" /><path d="M8 35.5H32" /><path d="M20 30L30.5 9.5" /><circle cx={27.6} cy={15.2} r={3} fill={f} stroke="none" /></>,
  // Seven days running: a neck with seven frets and its inlays.
  week: (f) => <><path d="M2.5 11.5H37.5V28.5H2.5Z" /><path d="M2.5 10.5V29.5" strokeWidth={5} /><path d="M10 11.5V28.5M17 11.5V28.5M23.5 11.5V28.5M29.5 11.5V28.5" strokeWidth={2} /><path d="M5 15.5H37.5M5 20H37.5M5 24.5H37.5" strokeWidth={1.25} /><circle cx={13.5} cy={20} r={2.4} fill={f} stroke="none" /><circle cx={26.5} cy={20} r={2.4} fill={f} stroke="none" /><circle cx={33.5} cy={16.4} r={1.9} fill={f} stroke="none" /><circle cx={33.5} cy={23.6} r={1.9} fill={f} stroke="none" /></>,
  // Twenty days in a month: a combo amp, handle, knobs and grille.
  month: (f) => <><path d="M15 9V6.5Q15 4.5 17 4.5H23Q25 4.5 25 6.5V9" strokeWidth={2.6} /><rect x={2.5} y={9} width={35} height={27} rx={3.2} /><path d="M2.5 16H37.5" strokeWidth={2.2} /><g fill={f} stroke="none"><circle cx={8} cy={12.5} r={1.5} /><circle cx={13} cy={12.5} r={1.5} /><circle cx={18} cy={12.5} r={1.5} /><circle cx={23} cy={12.5} r={1.5} /></g><circle cx={32} cy={12.5} r={1.5} /><path d="M8 20.5V31.5M11.5 20.5V31.5M15 20.5V31.5M18.5 20.5V31.5M22 20.5V31.5M25.5 20.5V31.5M29 20.5V31.5M32.5 20.5V31.5" strokeWidth={1.7} /></>,
  // Fifty days in: the headstock, three a side.
  fifty: (f) => <><path d="M12.5 3.5H27.5Q31 3.5 30.7 7L28.6 25.5H11.4L9.3 7Q9 3.5 12.5 3.5Z" /><path d="M10.8 25.5H29.2" strokeWidth={4} /><path d="M14 27.5V38.5M26 27.5V38.5" /><path d="M18 27.5V38.5M22 27.5V38.5" strokeWidth={1.5} opacity={0.8} /><g fill={f} stroke="none"><circle cx={4.8} cy={8.5} r={2.5} /><circle cx={4.8} cy={15} r={2.5} /><circle cx={4.8} cy={21.5} r={2.5} /><circle cx={35.2} cy={8.5} r={2.5} /><circle cx={35.2} cy={15} r={2.5} /><circle cx={35.2} cy={21.5} r={2.5} /></g></>,
  // A hundred days in: the whole acoustic.
  hundred: (f) => <><path d="M20 1.5V13" strokeWidth={4.2} /><path d="M20 13C26 13 29.2 16.4 28 21C27.4 23.2 31 24.8 31.2 30.4C31.4 36.4 26.4 39.5 20 39.5C13.6 39.5 8.6 36.4 8.8 30.4C9 24.8 12.6 23.2 12 21C10.8 16.4 14 13 20 13Z" /><circle cx={20} cy={24.2} r={3.4} /><path d="M15.6 33H24.4" strokeWidth={2.8} /><circle cx={20} cy={1.4} r={1.7} fill={f} stroke="none" /></>,
  // Through the gate: a chord box with its shape in.
  gate: (f) => <><path d="M9 7H31" strokeWidth={4.2} /><path d="M9 7V36M16.3 7V36M23.7 7V36M31 7V36" strokeWidth={1.9} /><path d="M9 16.5H31M9 26H31M9 35.5H31" strokeWidth={1.9} /><circle cx={16.3} cy={11.8} r={3.1} fill={f} stroke="none" /><circle cx={23.7} cy={21.2} r={3.1} fill={f} stroke="none" /><circle cx={31} cy={21.2} r={3.1} fill={f} stroke="none" /></>,
  // Five pairs past the gate: two chord boxes, one changing into the next.
  pairs: (f) => <><g opacity={0.72}><path d="M16 4H36" strokeWidth={3.6} /><path d="M16 4V25M22.7 4V25M29.3 4V25M36 4V25M16 11H36M16 18H36" strokeWidth={1.7} /></g><rect x={3} y={14.5} width={21} height={23} rx={0.6} fill="var(--aw-face-end)" stroke="none" /><path d="M4 15H23" strokeWidth={4} /><path d="M4 15V37M10.3 15V37M16.7 15V37M23 15V37M4 22.3H23M4 29.6H23M4 37H23" strokeWidth={1.8} /><circle cx={10.3} cy={18.7} r={2.9} fill={f} stroke="none" /><circle cx={16.7} cy={26} r={2.9} fill={f} stroke="none" /></>,
  // Every open chord: strings ringing open from the nut, drawn four-string like the app's chord boxes.
  open: () => <><path d="M3 17H37" strokeWidth={4.4} /><path d="M6 19V38M14.7 19V38M23.3 19V38M32 19V38" strokeWidth={1.9} /><g strokeWidth={2.4}><circle cx={6} cy={8.5} r={3.2} /><circle cx={14.7} cy={8.5} r={3.2} /><circle cx={23.3} cy={8.5} r={3.2} /><circle cx={32} cy={8.5} r={3.2} /></g></>,
  // Back at it: the repeat sign, back to the top.
  back: (f) => <><path d="M9 5V35" strokeWidth={6.4} /><path d="M18 5V35" strokeWidth={2.6} /><circle cx={27.5} cy={14.5} r={3.6} fill={f} stroke="none" /><circle cx={27.5} cy={25.5} r={3.6} fill={f} stroke="none" /></>,
  // An hour in one day: the stopwatch, a full lap.
  hour: (f) => <><circle cx={20} cy={23} r={14} /><path d="M16.5 3.5H23.5M20 3.5V9" /><path d="M31.5 9.5L33.8 7.2" /><path d="M20 12.5V14.8M30.5 23H28.2M20 33.5V31.2M9.5 23H11.8" strokeWidth={2.2} /><path d="M20 23V15.6" strokeWidth={2.8} /><circle cx={20} cy={23} r={2.2} fill={f} stroke="none" /></>,
  hidden: (f) => <><path d="M14.5 13.5C14.5 7.5 25.5 7.5 25.5 13.5C25.5 18 20 18.6 20 23.6" strokeWidth={3.6} /><circle cx={20} cy={30.6} r={2.4} fill={f} stroke="none" /></>,
};

/**
 * One award's medal. `progress` (0..1) draws round the rim of a locked medal in its tier's metal.
 * Width is `size`; the pick is 112/100 tall.
 */
export function Badge({ id, state, size, progress = 0, label }: { id: AwardId; state: BadgeState; size: number; progress?: number; label?: string }) {
  const u = useId().replace(/:/g, '');
  const tier = TIER[id];
  const m = metal(tier);
  const lit = state === 'earned' || state === 'new';
  const glyph = state === 'hidden' ? EMBLEM.hidden : EMBLEM[id];
  return (
    <svg viewBox="0 0 100 112" width={size} height={size * 1.12} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      className={`aw-badge shrink-0 overflow-visible ${state === 'new' ? 'aw-new' : ''} ${lit ? 'aw-lit' : 'aw-off'}`}
      style={{ ['--aw-face-end' as string]: lit ? m.face[1] : 'var(--aw-off-face2)' }}>
      <defs>
        <linearGradient id={`r${u}`} x1="10" y1="4" x2="90" y2="108" gradientUnits="userSpaceOnUse">
          {lit ? m.rim.map((c, i) => <stop key={i} offset={[0, 0.38, 0.78, 1][i]} stopColor={c} />)
            : <><stop offset="0" stopColor="var(--aw-off-rim1)" /><stop offset="1" stopColor="var(--aw-off-rim2)" /></>}
        </linearGradient>
        <linearGradient id={`f${u}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit ? m.face[0] : 'var(--aw-off-face1)'} /><stop offset="1" stopColor={lit ? m.face[1] : 'var(--aw-off-face2)'} />
        </linearGradient>
        <linearGradient id={`e${u}`} x1="0" y1="0" x2="0" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={lit ? m.emb[0] : 'var(--aw-off-emb)'} /><stop offset="1" stopColor={lit ? m.emb[1] : 'var(--aw-off-emb)'} />
        </linearGradient>
        <radialGradient id={`s${u}`} cx="34" cy="18" r="58" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--aw-white)" stopOpacity={lit ? 0.34 : 0.16} /><stop offset="1" stopColor="var(--aw-white)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`b${u}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--aw-white)" stopOpacity="0" /><stop offset=".5" stopColor="var(--aw-white)" stopOpacity=".75" /><stop offset="1" stopColor="var(--aw-white)" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`c${u}`}><path d={PICK} /></clipPath>
      </defs>
      <g className="aw-body">
        <path d={PICK} fill={`url(#r${u})`} className="aw-drop" />
        {/* Bevel: a lit upper lip and a shadowed lower one where the face sinks into the rim. */}
        <path d={PICK} transform={FACE} fill={`url(#f${u})`} />
        <path d={PICK} transform={FACE} fill="none" stroke={lit ? 'var(--aw-lit-groove)' : 'var(--aw-off-groove)'} strokeWidth={2.6} />
        <path d={PICK} transform="translate(50 48) scale(.835) translate(-50 -48)" fill="none" stroke="var(--aw-bevel)" strokeWidth={1} opacity={lit ? 1 : 0.5} />
        {state === 'progress' && <path d={PICK} fill="none" stroke="var(--aw-off-track)" strokeWidth={6} transform="translate(50 48) scale(.9) translate(-50 -48)" />}
        {state === 'progress' && progress > 0 && (
          <path d={PICK} fill="none" stroke={m.ring} strokeWidth={6} pathLength={100} strokeDasharray={`${Math.max(2, Math.min(100, progress * 100))} 100`} strokeLinecap="round" transform="translate(50 48) scale(.9) translate(-50 -48)" />
        )}
        <g transform={EMBLEM_AT} strokeWidth={3} {...E}>
          {/* Struck relief: shadow falls down-right, light catches up-left, so the emblem stands out of the metal.
              Locked medals invert it (a light lip below) and read as an empty die. */}
          <g stroke={lit ? 'var(--aw-relief-shade)' : 'var(--aw-off-lip)'} transform={`translate(${lit ? 0.6 : 0} ${lit ? 1.2 : 0.9})`}>{glyph(lit ? 'var(--aw-relief-shade)' : 'var(--aw-off-lip)')}</g>
          {lit && <g stroke="var(--aw-relief-light)" transform="translate(-.45 -.6)">{glyph('var(--aw-relief-light)')}</g>}
          <g stroke={`url(#e${u})`}>{glyph(`url(#e${u})`)}</g>
        </g>
        <path d={PICK} fill={`url(#s${u})`} pointerEvents="none" />
        {state === 'new' && <g clipPath={`url(#c${u})`}><rect className="aw-shine" x="-70" y="-10" width="46" height="140" fill={`url(#b${u})`} transform="skewX(-18)" /></g>}
      </g>
    </svg>
  );
}
