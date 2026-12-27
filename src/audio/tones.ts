/**
 * Notes the app plays to the player (the interval ear's questions, a riff's preview) on the guitar in hand
 * (Quick Setup). It never touches the mic, so naming an interval works with the mic off; the sung answer is
 * heard through the app's one microphone (notes.ts).
 */
import { strum, type Voice } from './guitar';
import { playPhrase } from './phrase';

export { warmNotes } from './phrase';

/** How long a played note rings before it is let go. */
export const TONE_SEC = 1.4;
const LEVEL = 0.8;
/** Six strings together are louder than one note, so each string of a chord is plucked softer. */
const CHORD_GAIN = 0.32;
/** Seconds between the chords of a progression: one strum each, apart enough to hear the change. */
export const CHORD_GAP_SEC = 1.1;
/** A strummed chord rings this long. */
export const CHORD_SEC = 1.6;

/** Plays each note `at` seconds from now. Resolves and rejects as playPhrase does. */
export const playNotes = (notes: readonly { midi: number; at: number }[]) =>
  playPhrase(Math.max(0, ...notes.map((n) => n.at)) + TONE_SEC, LEVEL, (guitar, out, t0) => {
    for (const { midi, at } of notes) guitar.pluck(out, midi, t0 + at).release(t0 + at + TONE_SEC);
  });

/**
 * Strums each chord down once, CHORD_GAP_SEC apart; a chord is the MIDI note on each string, null where
 * it's muted. `up` raises them all, in semitones (capo and tuning). Resolves and rejects as playPhrase does.
 */
export function playChords(chords: readonly (readonly (number | null)[])[], up = 0) {
  const sec = (chords.length - 1) * CHORD_GAP_SEC + CHORD_SEC;
  return playPhrase(sec, LEVEL, (guitar, out, t0) => {
    let ringing: (Voice | undefined)[] = [];
    chords.forEach((strings, i) => {
      ringing = strum(guitar, out, strings.map((m) => m && m + up), t0 + i * CHORD_GAP_SEC, 'down', CHORD_GAIN, ringing);
    });
    for (const v of ringing) v?.release(t0 + sec);
  });
}
