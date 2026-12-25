import type { ReactNode } from 'react';
import { audioInput, useInputLevel } from '../audio/browser';
import type { InputState } from '../audio/input';
import { MicIcon, micSentence } from '../app/mic';
import { LiveMeter } from '../ui/feedback';
import { getPref } from '../store/prefs';

/*
 * The line under the drill's tab: what to do now, and whether the mic hears it. A player new to this can't tell a
 * count-in from a screen that is stuck, or a note played wrong from one that never reached the mic.
 */

/** Seconds of scored notes going by with none named before the cue says so. */
const QUIET_SEC = 6;
/**
 * Whether the mic seems to hear nothing. Only scored notes count, from the first one due after the last note named to the
 * latest one due: chords are never named, so a stretch of them says nothing about the mic. `due` are the scored slots of
 * the loop, `len` slots long; `namedAt` and `at` run on over its laps.
 */
export function isQuiet(due: readonly number[], len: number, namedAt: number, at: number, slotSec: number) {
  const over = (x: number) => [0, 1].flatMap((k) => due.map((t) => (Math.floor(x / len) + k) * len + t));
  const first = Math.min(...over(namedAt).filter((t) => t >= namedAt));
  const last = Math.max(...over(at - len).filter((t) => t <= at));
  return (last - first) * slotSec >= QUIET_SEC;
}

type CueProps = {
  input: InputState;
  running: boolean;
  /** The count-in's length in beats (0 when it's off) and the beat it is on, from 1; null once it is over. */
  count: { of: number; at: number | null };
  quiet: boolean;
  /** Whether anything in the stretch being drilled can be scored. */
  scored: boolean;
  /** The audio clock has stopped, so the line can't move; `again` once restarting the sound didn't help. */
  stalled: false | 'first' | 'again';
  onRetry: () => void;
  onRestartSound: () => void;
};

/** What the cue says, also read out for the states a player has to act on. */
export function cueSentence({ input, running, count, quiet, scored, stalled }: Omit<CueProps, 'onRetry' | 'onRestartSound'>): string {
  if (running && input.status !== 'live') return micSentence(input);
  if (stalled) return stalled === 'first' ? 'The sound stopped, so the line can’t move.' : 'The sound is still stuck. Close other tabs and apps that use it, then reload.';
  if (running && count.at !== null) return 'Wait for the count';
  if (running && !scored) return 'Play along. The grey notes aren’t scored.';
  if (running) return quiet ? 'Can’t hear your guitar. Play louder, or move closer to the mic.' : 'Play each note as the line reaches it';
  return count.of > 0 ? 'Wait for the count, then play along.' : 'Play each note as the line reaches it.';
}

/** Starts the mic and its audio clock over, on the input the player chose. */
export const restartSound = () => {
  const restart = (id?: string) => audioInput.switchDevice(id);
  void getPref('inputDeviceId').then(restart, () => restart());
};

export function Cue(props: CueProps) {
  const { input, running, count, stalled, onRetry, onRestartSound } = props;
  const text = cueSentence(props);
  const broken = running && input.status !== 'live' && input.status !== 'starting';
  const act = broken && input.status !== 'unavailable' ? { label: 'Try again', on: onRetry }
    : stalled === 'first' ? { label: 'Restart sound', on: onRestartSound }
    : stalled === 'again' ? { label: 'Reload', on: () => location.reload() } : null;
  let lead: ReactNode = null;
  if (running && input.status === 'live' && !stalled) lead = count.at === null ? <Hearing input={input} /> : <Beats of={count.of} at={count.at} />;
  return (
    <div className="flex min-h-14 items-center justify-center gap-3 text-subhead font-semibold text-label2">
      {lead}
      <p className={`min-w-0 text-balance leading-snug ${broken || stalled ? 'text-bad' : ''}`}>{text}</p>
      {act && <button type="button" onClick={act.on} className="press h-11 shrink-0 rounded-full bg-tint/15 px-4 text-tint-text">{act.label}</button>}
    </div>
  );
}

function Hearing({ input }: { input: InputState }) {
  const level = useInputLevel();
  return <span className="flex shrink-0 items-center gap-1.5"><MicIcon state={input} size={20} /><LiveMeter level={level} bars={8} height={18} /></span>;
}

function Beats({ of, at }: { of: number; at: number }) {
  return (
    <span className="num flex shrink-0 gap-2 text-title2 font-bold" aria-hidden>
      {Array.from({ length: of }, (_, i) => <span key={i} className={i + 1 === at ? 'text-tint-text' : 'text-label3'}>{i + 1}</span>)}
    </span>
  );
}
