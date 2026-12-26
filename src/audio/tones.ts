/**
 * Notes the app plays to the player (the interval ear's questions, a riff's preview) on the guitar in hand
 * (Quick Setup), through an output-only audio context. It never touches the mic, so naming an interval works
 * with the mic off; the sung answer is heard through the app's one microphone (notes.ts).
 */
import { guitarKind } from '../app/guitar';
import { startGuitar, strum, warmGuitar, type Voice } from './guitar';

/** How long a played note rings before it is let go. */
export const TONE_SEC = 1.4;
const LEVEL = 0.8;
/** Six strings together are louder than one note, so each string of a chord is plucked softer. */
const CHORD_GAIN = 0.32;
/** Seconds between the chords of a progression: one strum each, apart enough to hear the change. */
export const CHORD_GAP_SEC = 1.1;
/** A strummed chord rings this long. */
export const CHORD_SEC = 1.6;
/** Stopping a question fades its notes out over this, rather than cutting them. */
const STOP_FADE_SEC = 0.06;

/**
 * Loads the guitar before the first question, so the drill's timers and the notes start together. A failure
 * is left for playNotes to report: it tries again and says so.
 */
export const warmNotes = () => warmGuitar(guitarKind.ready());

/**
 * Plays each note `at` seconds from now. Resolves once the context is running and the notes are loaded,
 * with a `stop` that fades out whatever of it is still to ring; rejects with a SoundProblem, so the drill can say
 * it can't play rather than ask a question nobody heard.
 */
export async function playNotes(notes: readonly { midi: number; at: number }[]): Promise<{ stop: () => void }> {
  const { c, guitar } = await startGuitar(guitarKind.ready());
  const out = new GainNode(c, { gain: LEVEL });
  out.connect(c.destination);
  const t0 = c.currentTime + 0.02;
  for (const { midi, at } of notes) guitar.pluck(out, midi, t0 + at).release(t0 + at + TONE_SEC);
  const last = notes.reduce((m, n) => Math.max(m, n.at), 0);
  const done = setTimeout(() => out.disconnect(), (t0 - c.currentTime + last + TONE_SEC + 0.2) * 1000);
  return {
    stop() {
      clearTimeout(done);
      // A short fade, not a cut: a cut mid-wave clicks.
      out.gain.cancelScheduledValues(c.currentTime);
      out.gain.setTargetAtTime(0, c.currentTime, STOP_FADE_SEC / 3);
      setTimeout(() => out.disconnect(), STOP_FADE_SEC * 1000 + 50);
    },
  };
}

/**
 * Strums each chord down once, CHORD_GAP_SEC apart; a chord is the MIDI note on each string, null where
 * it's muted. `up` raises them all, in semitones (capo and tuning). Resolves and rejects as playNotes does.
 */
export async function playChords(chords: readonly (readonly (number | null)[])[], up = 0): Promise<{ stop: () => void }> {
  const { c, guitar } = await startGuitar(guitarKind.ready());
  const out = new GainNode(c, { gain: LEVEL });
  out.connect(c.destination);
  const t0 = c.currentTime + 0.02;
  let ringing: (Voice | undefined)[] = [];
  chords.forEach((strings, i) => {
    ringing = strum(guitar, out, strings.map((m) => m && m + up), t0 + i * CHORD_GAP_SEC, 'down', CHORD_GAIN, ringing);
  });
  const end = t0 + (chords.length - 1) * CHORD_GAP_SEC + CHORD_SEC;
  for (const v of ringing) v?.release(end);
  const done = setTimeout(() => out.disconnect(), (end - c.currentTime + 0.2) * 1000);
  return {
    stop() {
      clearTimeout(done);
      out.gain.cancelScheduledValues(c.currentTime);
      out.gain.setTargetAtTime(0, c.currentTime, STOP_FADE_SEC / 3);
      setTimeout(() => out.disconnect(), STOP_FADE_SEC * 1000 + 50);
    },
  };
}
