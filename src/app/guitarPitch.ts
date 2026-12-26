/* What the guitar in hand sounds like: its capo and the tuner's settings, as every drill hears and plays it. */
import { midiOf, refCentsOf, STANDARD, type Tuning } from '../audio/tunings';
import { tunerPrefs, useTunerPrefs } from './tunerPrefs';
import { capoPref } from './capoPref';

/** `up`: semitones every fret sounds above a standard guitar with no capo, below zero when it is tuned down. `refHz`: its A4. */
export type GuitarPitch = { up: number; refHz: number };

/** Semitones the whole guitar moved from standard, or null when its strings moved apart. */
function moved(t: Tuning): number | null {
  const [first = 0, ...rest] = t.strings.map((name, s) => midiOf(name) - midiOf(STANDARD.strings[s] ?? name));
  return rest.every((by) => by === first) ? first : null;
}

/**
 * The tuning drills listen in. Shapes, scales and riffs are drawn for standard's intervals, so a guitar tuned down as a whole
 * plays them lower, but in Drop D or an open tuning the same frets are other notes: those drills need standard.
 */
export const drillTuning = (t: Tuning): Tuning => (moved(t) === null ? STANDARD : t);

/** The tuning a drill listens in, to name on screen when the tuner isn't on standard: the drill's own, which it may not share. */
export const tuningSign = (t: Tuning): string | null => (t === STANDARD ? null : drillTuning(t) === STANDARD ? 'Standard tuning' : t.name);

export const pitchOf = (capo: number, tuning: Tuning, refHz: number): GuitarPitch => ({ up: capo + (moved(tuning) ?? 0), refHz });

/** Semitones to raise what the app's own guitar plays, so it sounds in tune with the one in hand. Not whole when A4 isn't 440. */
export const playedUp = ({ up, refHz }: GuitarPitch) => up + refCentsOf(refHz) / 100;

export function useGuitarPitch(): GuitarPitch {
  const { tuning, refHz } = useTunerPrefs();
  return pitchOf(capoPref.use(), tuning, refHz);
}

/** The same outside React, once the stored settings are read. Unreadable ones are standard at 440, as in the tuner. */
export const guitarPitch = (): Promise<GuitarPitch> =>
  Promise.all([capoPref.ready(), tunerPrefs()]).then(([capo, { tuning, refHz }]) => pitchOf(capo, tuning, refHz));
