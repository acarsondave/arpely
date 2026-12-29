/** The drill metronome's records in the `prefs` store, kept apart so prefTypes stays one screen. */

/** How a run went for tempo: `none` is a run that says nothing about it (no sound, cut short, a middling count). */
export type Outcome = 'clean' | 'miss' | 'none';

/** One run with the click sounding. `score` is the drill's count, for judging later runs (src/practice/tempo.ts). */
export type TempoRun = { bpm: number; outcome: Outcome; manual: boolean; at: number; score?: number };

export type TempoPrefs = {
  /** Each drill's last few metronome runs, keyed by drill and chords. */
  tempo: Record<string, TempoRun[]>;
  /** Each drill's metronome switch as last left, by the same key: read with `startsClicking`, written with `withClick`. */
  metronome: Record<string, boolean>;
};

/**
 * Drills once started silent, so a plain `false` from then may only be a click someone tried. A switch made
 * since is marked under this key, in the same record, which older versions of the app still accept.
 */
const chosenKey = (key: string) => `chosen:${key}`;

/**
 * Whether a drill's click starts with it: yes, until the player turns it off there. A song is played to its
 * recording, which a click at another tempo fights, so there it waits to be turned on.
 */
export function startsClicking(kept: TempoPrefs['metronome'] | undefined, key: string): boolean {
  const asked = kept?.[chosenKey(key)] || key.startsWith('timed:song:');
  return !asked || kept?.[key] === true;
}

export const withClick = (kept: TempoPrefs['metronome'] | undefined, key: string, on: boolean): TempoPrefs['metronome'] => ({ ...kept, [key]: on, [chosenKey(key)]: true });
