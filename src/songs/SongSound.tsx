import { CircleNotch, Pause, Play, SpeakerHigh, SpeakerSlash, WarningCircle } from '../ui/icons';
import type { SongState } from './songState';

/* The app's own guitar on the song screens: its on/off button, the Play button's state, and why it made no sound. */

/** What the Play button does now: a press while the guitar loads calls it off. */
export const playLabel = (s: SongState) => (s.sound.starting ? 'Stop loading the guitar' : s.clock.playing ? 'Pause' : 'Play');

export function PlayGlyph({ s, size }: { s: SongState; size: number }) {
  if (s.sound.starting) return <CircleNotch size={size} weight="bold" className="animate-spin motion-reduce:animate-none" aria-hidden />;
  return s.clock.playing ? <Pause size={size} weight="fill" aria-hidden /> : <Play size={size} weight="fill" aria-hidden />;
}

/** Off, the chart runs in silence. */
export function GuitarButton({ s }: { s: SongState }) {
  const { on, toggle } = s.sound;
  return (
    <button
      type="button"
      aria-label="Guitar sound"
      aria-pressed={on}
      onClick={toggle}
      className={`press hover-lift grid size-11 shrink-0 place-items-center rounded-full ${on ? 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--outline-ring)]' : 'bg-cell2 text-label2 shadow-[inset_0_0_0_1.5px_var(--label3-graphic)]'}`}
    >
      {on ? <SpeakerHigh size={20} weight="fill" aria-hidden /> : <SpeakerSlash size={20} weight="bold" aria-hidden />}
    </button>
  );
}

/** Why the last press made no sound, over the transport's top edge, so nothing moves under the thumb that tries again. */
export function GuitarProblem({ s }: { s: SongState }) {
  if (!s.sound.problem) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-full flex justify-center px-4 pb-2">
      <p role="alert" className="fx-pop flex items-center gap-2 rounded-card bg-cell px-4 py-2.5 text-callout font-semibold shadow-lg ring-1 ring-sep">
        <WarningCircle size={20} weight="bold" className="shrink-0 text-bad" aria-hidden />
        {s.sound.problem}
      </p>
    </div>
  );
}
