import { Ear, HandPalm, Play, Timer } from './icons';
import { DRILL_ICON } from './parts';
import { drillOf, type DrillKind, type Task } from '../store/model';

/** Drills the microphone scores; the rest run on a timer whatever the mic does. */
const COUNTED: ReadonlySet<DrillKind> = new Set(['changes', 'trainer', 'rotation', 'reinforce', 'timing', 'pattern']);

function HowCounted({ drill, mic, size }: { drill: DrillKind; mic: boolean; size: number }) {
  // A song plays through to its end, and its glyph is drawn 2px smaller than the others.
  if (drill === 'song') return <Play size={size - 2} weight="fill" aria-label="plays through" />;
  if (!COUNTED.has(drill)) return <Timer size={size} aria-label="timed" />;
  return mic ? <Ear size={size} weight="fill" className="text-ok" aria-label="counted by the mic" /> : <HandPalm size={size} weight="fill" aria-label="ticked by you" />;
}

const minutes = (s: number) => `${Math.round(s / 60)} min`;
/** A song's length as its recording reads, 2:21. */
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** How wide the plan bar draws a song: three minutes, since the song's own length is not the plan's. */
const SONG_BAR = 180;

/**
 * A plan before it is saved: the lane bar with its length, then one row per task saying how it is
 * counted. Onboarding's first session and Today's starter template draw the same thing.
 * `wide` lets very wide desktop stages split the rows into two columns.
 */
export function PlanPreview({ plan, mic, desk, wide = false }: { plan: readonly Task[]; mic: boolean; desk: boolean; wide?: boolean }) {
  // A song lasts as long as its recording, so the total counts the drills and the song follows as "+ song".
  const song = plan.some((t) => t.drill === 'song');
  const total = plan.reduce((a, t) => (t.drill === 'song' ? a : a + t.seconds), 0);
  return (
    <>
      <div className={`flex overflow-hidden rounded-2xl ${desk ? 'h-16 gap-1' : 'h-12 gap-0.75'}`} role="img" aria-label={`About ${minutes(total)}${song ? ', then a song' : ''}`}>
        {plan.map((t) => {
          const Glyph = DRILL_ICON[t.drill];
          const isSong = t.drill === 'song';
          return (
            <span key={t.id} className={`grid place-items-center text-on-lane ${isSong ? 'song-tail' : ''}`} style={{ flex: isSong ? SONG_BAR : t.seconds, backgroundColor: `var(--lane-${drillOf(t.drill).lane})` }}>
              <Glyph size={desk ? 22 : 18} weight="bold" aria-hidden />
            </span>
          );
        })}
      </div>
      <div className="num mt-2 flex justify-between text-footnote text-label2">
        <span>0</span>
        <span className="flex items-center gap-1 font-semibold text-label">
          {minutes(total)}
          {song && <span className="font-normal text-label2">+ song</span>}
        </span>
      </div>
      <ul className={desk ? `mt-5 grid grid-cols-1 gap-x-6 ${wide ? '2xl:grid-cols-2' : ''}` : 'card-edge mt-4 overflow-hidden rounded-card bg-cell [&>*+*]:hair-above'}>
        {plan.map((t) => (
          <li key={t.id} className={`flex items-center gap-3 ${desk ? 'min-h-13 border-b border-sep/70' : 'min-h-12 px-4'}`}>
            <span className={`w-1.5 shrink-0 rounded-full ${desk ? 'h-7' : 'h-6'}`} style={{ background: `var(--lane-${drillOf(t.drill).lane})` }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-body">{t.title}</span>
            <span className={`grid place-items-center text-label2 ${desk ? 'w-7' : 'w-6'}`}>
              <HowCounted drill={t.drill} mic={mic} size={desk ? 19 : 17} />
            </span>
            <span className={`num text-right text-subhead text-label2 ${desk ? 'w-14' : 'w-12'}`}>{t.drill === 'song' ? clock(t.seconds) : minutes(t.seconds)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
