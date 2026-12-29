import type { StrumPattern } from '../audio/pattern';
import { SCALE_BPM, type ScaleConfig } from '../drills/scales';
import { PATTERN_BPM, type Task } from '../store/model';
import { useDrillTempo } from './metronome';

/** Starting tempos of the click-led drills, before any run of theirs moves it (tempo.ts). */
export const TIMING_BPM = 80;
/** A task run on the clock names no tempo of its own unless the routine set one: a slow, even pulse to start from. */
export const TIMED_BPM = 60;
/** Slow enough to change shape on the bar at. */
const CHORDS_BPM = 60;
export { PATTERN_BPM };

/** Where a drill keeps its tempo runs, and the tempo it starts from. */
export type TempoAt = { key: string; start: number };

/*
 * Read by the drill and, before it, by the coach (coachTempo.ts) and the count-in (countTempo.ts): one place for
 * the key, so what the player hears first can't drift from the tempo the drill then picks.
 */
/** A task on the clock keeps its tempo by its name. Picking shares it: off the mic it runs on the clock, and before it was scored it always did. */
export const timedTempo = (task: Pick<Task, 'drill' | 'title' | 'tempo'>): TempoAt => ({ key: `timed:${task.drill}:${task.title}`, start: task.tempo ?? TIMED_BPM });
/** Strum timing keeps its tempo per starting tempo. */
export function timingTempo(task: Pick<Task, 'drill' | 'title' | 'tempo'>): TempoAt {
  if (task.drill === 'picking') return timedTempo(task);
  const start = task.tempo ?? TIMING_BPM;
  return { key: `timing:${start}`, start };
}
/** Strum patterns keep theirs per pattern. */
export const patternTempo = (task: Pick<Task, 'tempo'>, pattern: StrumPattern): TempoAt => ({ key: `patterns:${pattern.name}`, start: task.tempo ?? PATTERN_BPM });
/** Each chord drill and chord set keeps its own: a G to C change runs at its own pace, not at D to A's. */
export const chordTempo = (task: Pick<Task, 'drill' | 'chords'>): TempoAt => ({ key: `${task.drill}:${(task.chords ?? []).join('-')}`, start: CHORDS_BPM });
/** A scale keeps one per scale, key and position. */
export const scaleTempo = (cfg: Pick<ScaleConfig, 'scale' | 'key' | 'position'>): TempoAt => ({ key: `scales:${cfg.scale}-${cfg.key}-${cfg.position}`, start: SCALE_BPM });

// In both, the click is the drill: with it off there is nothing to score, so it starts on every time. The tempo is moved by the rules in tempo.ts.
const useTempoAt = (at: TempoAt) => useDrillTempo(at.key, at.start, true);
export const useTimingTempo = (task: Pick<Task, 'drill' | 'title' | 'tempo'>) => useTempoAt(timingTempo(task));
export const usePatternTempo = (task: Pick<Task, 'tempo'>, pattern: StrumPattern) => useTempoAt(patternTempo(task, pattern));
