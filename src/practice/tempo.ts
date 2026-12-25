/**
 * The metronome's own tempo choice: plain rules over the drill's past runs, no model. It climbs
 * only after two clean runs in a row at the same tempo, eases off one step after a miss, and never
 * overrides a tempo the player set by hand on the last run. The player can always change it.
 */

export const MIN_BPM = 40;
export const MAX_BPM = 200;
/** One nudge: small enough that a step up still feels like the same exercise. */
export const STEP = 4;
/** Past this gap the hands are cold, so a return starts one step under where it left off. */
export const RUST_MS = 14 * 24 * 60 * 60 * 1000;
/** How many runs a drill remembers: enough for the rules, small enough for a pref record. */
export const KEEP = 6;

import type { Outcome, TempoRun } from '../store/tempoPrefs';

export type { Outcome, TempoRun };

export type TempoPick = {
  bpm: number;
  /** Chosen by the rules from past runs, not the player or the drill's default: the screen marks it quietly. */
  auto: boolean;
  why: 'first' | 'manual' | 'up' | 'down' | 'hold' | 'rust';
};

const clamp = (bpm: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));

/** The tempo for the next run, from `runs` (oldest first) and the drill's starting tempo. */
export function pickTempo(runs: readonly TempoRun[], start: number, now: number): TempoPick {
  const told = runs.filter((r) => r.outcome !== 'none');
  const last = runs.at(-1);
  if (!last) return { bpm: clamp(start), auto: false, why: 'first' };
  if (now - last.at > RUST_MS) return { bpm: clamp(last.bpm - STEP), auto: true, why: 'rust' };
  // A hand-set tempo stands for the next run whatever happened: the rules never fight the player.
  if (last.manual) return { bpm: clamp(last.bpm), auto: false, why: 'manual' };
  const prev = told.at(-1);
  // Nothing scored yet (or a drill that never scores): the tempo is still the one it started at, not a rule's.
  if (!prev) return { bpm: clamp(last.bpm), auto: false, why: 'hold' };
  if (prev.outcome === 'miss') return { bpm: clamp(prev.bpm - STEP), auto: true, why: 'down' };
  const before = told.at(-2);
  if (before && before.outcome === 'clean' && before.bpm === prev.bpm) return { bpm: clamp(prev.bpm + STEP), auto: true, why: 'up' };
  return { bpm: clamp(prev.bpm), auto: true, why: 'hold' };
}

/** `runs` with `run` added, trimmed to the last KEEP. */
export function addRun(runs: readonly TempoRun[], run: TempoRun): TempoRun[] {
  return [...runs, { ...run, bpm: clamp(run.bpm) }].slice(-KEEP);
}

/**
 * A counted run as a tempo outcome, against `ref`: the last kept count at this tempo, else the last one at a
 * slower tempo (a step up is judged on holding most of what the player had before it). At or above `ref` is
 * clean, as is 90% of a slower tempo's count; under 80% is a miss; between says nothing. A run with nothing
 * kept says nothing, and with no count to compare at all, a counted run is clean.
 */
export function countOutcome(count: number | undefined, ref: { score: number; slower: boolean } | undefined): Outcome {
  if (count === undefined || count <= 0) return 'none';
  if (ref === undefined) return 'clean';
  if (count >= ref.score * (ref.slower ? 0.9 : 1)) return 'clean';
  return count < ref.score * 0.8 ? 'miss' : 'none';
}

/** The count a run at `bpm` is judged against (see countOutcome), from `runs` oldest first. */
export function scoreRef(runs: readonly TempoRun[], bpm: number): { score: number; slower: boolean } | undefined {
  const same = runs.findLast((r) => r.bpm === bpm && r.score !== undefined);
  if (same?.score !== undefined) return { score: same.score, slower: false };
  const below = runs.findLast((r) => r.bpm < bpm && r.score !== undefined);
  return below?.score !== undefined ? { score: below.score, slower: true } : undefined;
}
