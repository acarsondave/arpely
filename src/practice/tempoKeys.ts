import type { StrumPattern } from '../audio/pattern';
import { PATTERN_BPM, type Task } from '../store/model';
import { useDrillTempo } from './metronome';

/** Starting tempos of the click-led drills, before any run of theirs moves it (tempo.ts). */
export const TIMING_BPM = 80;
export { PATTERN_BPM };

/** Where a drill keeps its tempo runs, and the tempo it starts from. */
export type TempoAt = { key: string; start: number };

/*
 * Read by the drill and, at the rest before it, by the coach (coachTempo.ts): one place for the key, so
 * what the coach says can't drift from the tempo the drill then picks.
 */
/** Strum timing keeps its tempo per starting tempo. */
export function timingTempo(task: Pick<Task, 'tempo'>): TempoAt {
  const start = task.tempo ?? TIMING_BPM;
  return { key: `timing:${start}`, start };
}
/** Strum patterns keep theirs per pattern. */
export const patternTempo = (task: Pick<Task, 'tempo'>, pattern: StrumPattern): TempoAt => ({ key: `patterns:${pattern.name}`, start: task.tempo ?? PATTERN_BPM });

// In both, the click is the drill, so it starts on; the tempo is moved by the rules in tempo.ts.
const useTempoAt = (at: TempoAt) => useDrillTempo(at.key, at.start, true);
export const useTimingTempo = (task: Pick<Task, 'tempo'>) => useTempoAt(timingTempo(task));
export const usePatternTempo = (task: Pick<Task, 'tempo'>, pattern: StrumPattern) => useTempoAt(patternTempo(task, pattern));
