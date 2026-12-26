import { ARROW } from '../songs/parts';
import { Play, WarningCircle } from '../ui/icons';

/* A lesson above, the song it becomes below. The video's timeline is cut where the bars are, so the moment being played sits over its bar. */

type Beat = { chord: string; doubt?: boolean };
const BARS: readonly (readonly Beat[])[] = [[{ chord: 'G' }], [{ chord: 'D' }], [{ chord: 'Em' }], [{ chord: 'C' }, { chord: 'D', doubt: true }]];
const NOW = 2;
const PARTS = ['Intro', 'Verse', 'Chorus', 'Verse'];
const HERE = 1;
const STRUM = ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'] as const;
const FOUR = 'grid grid-cols-4 gap-1.5';
/** Each bar lands after the one before it, once. */
const inTurn = (i: number) => ({ animationDelay: `calc(var(--dur-stagger) * ${i * 2})` });

/** The neck as a lesson films it: a capo, six strings, and two fingers holding E minor. Drawn in percent, so a wide sheet makes it longer, not bigger. */
const Neck = () => (
  <svg className="absolute inset-0 size-full text-(--on-video)">
    {['60%', '72%', '84%', '96%'].map((x) => <line key={x} x1={x} x2={x} y1={10} y2={70} stroke="currentColor" strokeWidth={1.5} opacity={0.28} />)}
    {[13, 24, 35, 46, 57, 68].map((y, i) => <line key={y} x1="0%" x2="100%" y1={y} y2={y} stroke="currentColor" strokeWidth={0.8 + i * 0.22} opacity={0.42} />)}
    <rect x="48%" y={7} width={8} height={66} rx={4} fill="currentColor" opacity={0.7} />
    {[46, 57].map((y) => <circle key={y} cx="66%" cy={y} r={4.8} fill="currentColor" />)}
  </svg>
);

const SAYS = 'An example. A lesson video becomes a verse of four bars: G, D, E minor, then C and D. It has a strum, a capo on fret 2, and the order of the parts. The last chord is marked to check.';

export function Example() {
  return (
    <div role="img" aria-label={SAYS} className="rounded-card bg-(--sheet-cell) p-2 lg:bg-(--desk-panel)">
      <div className="relative h-24 overflow-hidden rounded-xl bg-(--cam)">
        <Neck />
        <span className="absolute top-2 right-2 rounded-lg bg-(--video-chip) px-2 py-0.5 text-callout font-bold text-(--on-video)">Em</span>
        <span className="absolute top-2 left-2 flex items-center gap-1 rounded-lg bg-(--video-chip) px-2 py-0.5 text-footnote font-semibold text-(--on-video)">
          <Play size={12} weight="fill" />
          Lesson
        </span>
        <span className={`absolute inset-x-0 bottom-1.5 ${FOUR}`}>
          {BARS.map((_, i) => <span key={i} className={`mx-1.5 h-1 rounded-full ${i === NOW ? 'bg-tint' : i < NOW ? 'bg-(--on-video)' : 'bg-(--on-video)/35'}`} />)}
        </span>
      </div>
      <div className="flex justify-between px-1.5 pt-2.5 pb-1.5 text-footnote font-semibold">
        <span>Example song</span>
        <span className="text-label2">Capo 2</span>
      </div>
      <div className={FOUR}>
        {BARS.map((bar, i) => (
          <span key={i} style={inTurn(i)} className="fx-land flex h-13 gap-px overflow-hidden rounded-xl bg-cell2 text-body font-semibold">
            {bar.map(({ chord, doubt }) => (
              <span key={chord} className={`relative grid flex-1 place-items-center rounded-xl ${i === NOW ? 'bg-tint text-on-tint' : ''} ${doubt ? 'dashed-tint' : ''}`}>
                {chord}
                {doubt && <WarningCircle size={14} weight="fill" className="absolute top-0.5 right-0.5 text-tint" />}
              </span>
            ))}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-1.5 pt-2 pb-1 text-footnote text-label2">
        <span className="flex gap-2">{PARTS.map((part, i) => <span key={i} className={i === HERE ? 'font-semibold text-label' : ''}>{part}</span>)}</span>
        <span className="num tracking-wide">{STRUM.map((s) => ARROW[s] || '·').join('')}</span>
      </div>
    </div>
  );
}
