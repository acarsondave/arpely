import { expect, it } from 'vitest';
import { drumBeat, drumWave } from './drums';
import { heardIn, picked } from './pluck.fixture';

const SR = 48000;
/** `audio` with the drums over it, `level` of the speaker's most, a beat of `beatSec` from `from` on. */
function withDrums(audio: Float32Array, from: number, beatSec: number, level: number) {
  const out = audio.slice();
  for (let k = 0; from + k * beatSec < audio.length / SR; k++) for (const { drum, part } of drumBeat(k % 4, 4, 2)) {
    const at = Math.round((from + (k + part) * beatSec) * SR);
    drumWave(SR, drum).forEach((v, i) => at + i < out.length && (out[at + i] = (out[at + i] ?? 0) + level * v));
  }
  return out;
}

it('are never heard as a note, however loud', () => {
  for (const level of [0.03, 0.3, 1]) expect(heardIn(withDrums(picked([], 4), 0.3, 0.5, level))).toEqual([]);
});

it('hide none of the notes played with them as headphones leak them, from the low E up', () => {
  // A note on each beat and each half, under a kick, a snare or a hat. The strings peak near 0.3. A speaker's level on real playing was measured apart.
  const line = [40, 43, 45, 47, 50, 52, 55, 57, 59, 62, 64, 67, 64, 59, 52, 45];
  for (const late of [0, 0.07]) expect(heardIn(withDrums(picked(line, 0.3), 0.3 + late, 0.6, 0.06)).map((n) => n.midi)).toEqual(line);
});

it('leave the speaker room for two strokes at once', () => {
  const most = (d: 'kick' | 'snare' | 'hat') => Math.max(...drumWave(SR, d).map(Math.abs));
  expect(Math.max(most('kick'), most('snare')) + most('hat')).toBeLessThan(1);
});

it('keep a beat: kick on one, snare after, hats between', () => {
  const bar = (beats: number, slots = 2) => Array.from({ length: beats }, (_, b) => drumBeat(b, beats, slots)[0]?.drum[0]).join('');
  expect([bar(4), bar(3), bar(5), bar(2)]).toEqual(['ksks', 'kss', 'kskss', 'ks']);
  expect(drumBeat(0, 4, 2).filter((h) => h.drum === 'hat').map((h) => h.part)).toEqual([0, 0.5]);
  expect(drumBeat(0, 4, 3).filter((h) => h.drum === 'hat')).toHaveLength(3);
});
