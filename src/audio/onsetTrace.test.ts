import { expect, it } from 'vitest';
import { ChordHearer } from './chordHearer';
import { plucked } from './pluckTone.fixture';
import { RATE } from './strumTone.fixture';

/** The onset readings over one strum, fed in blocks of `size`. */
function trace(size: number) {
  const h = new ChordHearer(['G']);
  const audio = plucked([3, 2, 0, 0, 0, 3], 1, {}, 1.6, 12);
  const read: number[] = [];
  for (let i = 0; i < audio.length; i += size) {
    h.hear(audio.subarray(i, i + size), RATE);
    read.push(h.takeLevel().onset);
  }
  return read;
}

// A slow mic's blocks span several detector frames: the trace must keep the highest, wherever in the block it falls.
it('reads the same onset peak however long the blocks are', () => {
  const peak = Math.max(...trace(256));
  expect(peak).toBeGreaterThan(1);
  for (const size of [2048, 4096, 8192]) expect(Math.max(...trace(size))).toBeCloseTo(peak, 6);
});
