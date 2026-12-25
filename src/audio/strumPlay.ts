/* Plays a strum pattern so you can hear it before you drill it: an open G chord strummed on each down and up
   of the guitar in hand, silent on a rest, on an output-only context that never touches the mic. */
import { guitarKind } from '../app/guitar';
import { startGuitar, strum, type Voice } from './guitar';
import type { StrumPattern } from './pattern';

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
  const { c, guitar } = await startGuitar(guitarKind.ready());
  const out = new GainNode(c, { gain: 1 });
  out.connect(c.destination);
  const slot = 60 / bpm / pattern.perClick;
  const t0 = c.currentTime + 0.05;
  const n = pattern.strokes.length * BARS;
  let ringing: (Voice | undefined)[] = [];
  for (let i = 0; i < n; i++) {
    const stroke = pattern.strokes[i % pattern.strokes.length];
    if (stroke === undefined || stroke === 'rest') continue;
    const down = stroke === 'down';
    ringing = strum(guitar, out, down ? G_CHORD : UP_CHORD, t0 + i * slot, stroke, down ? DOWN_GAIN : UP_GAIN, ringing);
  }
  const seconds = n * slot + RING_SEC;
  for (const v of ringing) v?.release(t0 + seconds);
  const done = setTimeout(() => out.disconnect(), (seconds + 0.3) * 1000);
  return {
    seconds,
    stop() {
      clearTimeout(done);
      out.gain.setTargetAtTime(0, c.currentTime, 0.02);
      setTimeout(() => out.disconnect(), 150);
    },
  };
}
