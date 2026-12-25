/** The drill metronome's records in the `prefs` store, kept apart so prefTypes stays one screen. */

/** How a run went for tempo: `none` is a run that says nothing about it (no sound, cut short, a middling count). */
export type Outcome = 'clean' | 'miss' | 'none';

/** One run with the click sounding. `score` is the drill's count, for judging later runs (src/practice/tempo.ts). */
export type TempoRun = { bpm: number; outcome: Outcome; manual: boolean; at: number; score?: number };

export type TempoPrefs = {
  /** Each drill's last few metronome runs, keyed by drill and chords. */
  tempo: Record<string, TempoRun[]>;
  /** Whether each drill's metronome was left on, by the same key; off when unset. */
  metronome: Record<string, boolean>;
};
