import { RUST_MS } from '../practice/tempo';
import type { UserRiff } from '../store/db';
import { RAMP, clamp } from './follow';
import { beatIn, grainOf } from './count';
import { WEAK } from './session';

export type StartSpeed = {
  speed: number;
  /** Eased off by the rules rather than where the riff was left: the screen marks it quietly. */
  auto: boolean;
};

/**
 * Where a session starts: the riff's reached speed, one ramp step under it after a long gap or when
 * the last time ended under the weak line. Never below the ramp's start, and the reached speed itself is
 * kept, so a clean session climbs straight back. Inside the session the ramp only goes up (follow.ts).
 */
export function startSpeed(riff: Pick<UserRiff, 'speed' | 'clean' | 'playedAt'>, now: number): StartSpeed {
  const { speed, clean, playedAt } = riff;
  if (playedAt === undefined) return { speed: clamp(speed), auto: false };
  const cold = now - playedAt > RUST_MS;
  const shaky = clean !== undefined && clean < WEAK;
  if (!cold && !shaky) return { speed: clamp(speed), auto: false };
  const eased = Math.max(RAMP.start, speed - RAMP.step);
  return eased < speed ? { speed: clamp(eased), auto: true } : { speed: clamp(speed), auto: false };
}

/** Dots for a bar: one per beat, which is what the riff clock clicks. */
export const beatsIn = (bar: number, beat: number) => Math.max(1, Math.ceil(bar / beat));

/** Count-in clicks: a bar's worth, or four when a bar is too short to feel the pulse from or too long to wait for. */
export const countInFor = (bar: number, beat: number) => {
  const beats = beatsIn(bar, beat);
  return beats >= 3 && beats <= 6 ? beats : 4;
};

/** Slots the count-in takes on the staff: its clicks sit as close as the notes do, so it never pushes them out of view. */
export const countInSlots = (r: Parameters<typeof grainOf>[0]) => countInFor(r.bar, beatIn(r)) * grainOf(r);

/**
 * The dot to light for the riff clock's playhead (slots). Played, it snaps to the last click (riffClock
 * clicks every beat from the span's start `from`) and counts clicks from the bar's start, so on an
 * odd bar a bar line that falls between clicks lights nothing new. Counting in (negative slots), it counts
 * the count-in clicks from the first, which riffClock accents, holding on the last dot if the count-in has
 * more clicks than the bar.
 */
export function beatOf(pos: number, { bar, beat }: { bar: number; beat: number }, countIn: number, from = 0): number {
  const last = beatsIn(bar, beat) - 1;
  if (pos < 0) return Math.min(last, Math.max(0, countIn + Math.floor(pos / beat)));
  const click = from + beat * Math.floor((pos - from) / beat);
  return Math.min(last, Math.floor((click % bar) / beat));
}
