/* Plays a strum pattern so you can hear it before you drill it: an open G chord strummed on each down and up
   of the guitar in hand, silent on a rest. It never touches the mic. */
import { strum, type Voice } from './guitar';
import type { StrumPattern } from './pattern';
import { playPhrase } from './phrase';

/** Open G, low string to high, as MIDI notes. An up stroke catches only the top four. */
const G_CHORD = [43, 47, 50, 55, 59, 67];
const UP_CHORD = G_CHORD.map((m, i) => (i < G_CHORD.length - 4 ? null : m));
/** A down stroke digs in; an up stroke brushes the top strings. */
const DOWN_GAIN = 0.32;
const UP_GAIN = 0.2;
/** The last stroke rings this long before the pattern counts as played. */
const RING_SEC = 0.6;
/** The bpm a pattern is played at to hear it: the drill's own default. */
const HEAR_BPM = 90;
const BARS = 2;

/**
 * Plays `pattern` for two bars at `bpm`. Resolves once sound has started with its length in seconds
 * and a `stop`; rejects with a SoundProblem, so the button can say so.
 */
export async function playPattern(pattern: StrumPattern, bpm = HEAR_BPM): Promise<{ seconds: number; stop: () => void }> {
  const slot = 60 / bpm / pattern.perClick;
  const n = pattern.strokes.length * BARS;
  const seconds = n * slot + RING_SEC;
  const { stop } = await playPhrase(seconds, 1, (guitar, out, t0) => {
    let ringing: (Voice | undefined)[] = [];
    for (let i = 0; i < n; i++) {
      const stroke = pattern.strokes[i % pattern.strokes.length];
      if (stroke === undefined || stroke === 'rest') continue;
      const down = stroke === 'down';
      ringing = strum(guitar, out, down ? G_CHORD : UP_CHORD, t0 + i * slot, stroke, down ? DOWN_GAIN : UP_GAIN, ringing);
    }
    for (const v of ringing) v?.release(t0 + seconds);
  });
  return { seconds, stop };
}
