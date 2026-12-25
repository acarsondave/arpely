/* Everything a chord listener hears in a recording, fed the way the microphone feeds it. */
import { ChordHearer, type Heard } from './chordHearer';
import { RATE } from './strumTone.fixture';

const BLOCK = 1024;
const NAMES = ['E', 'A', 'D', 'G', 'C', 'Em', 'Am', 'Dm', 'E7', 'A7', 'D7', 'B7', 'Fmaj7', 'F'];

export function heardIn(audio: Float32Array): Heard[] {
  const hearer = new ChordHearer(NAMES);
  const out: Heard[] = [];
  for (let i = 0; i < audio.length; i += BLOCK) out.push(...hearer.hear(audio.subarray(i, i + BLOCK), RATE));
  return out;
}
