import { expect, it, vi } from 'vitest';
import { micHearer } from './micHearer';
import { plucked } from './pluckTone.fixture';
import { RATE } from './strumTone.fixture';

// A microphone never heard before, so each strum starts from nothing.
vi.mock('./browser', () => ({ audioInput: { micInfo: () => null } }));

const NAMES = ['E', 'A', 'D', 'G', 'C', 'Em', 'Am', 'Dm'];
const GRIPS = { G: [3, 2, 0, 0, 0, 3], C: [-1, 3, 2, 0, 1, 0], D: [-1, -1, 0, 2, 3, 2], Em: [0, 2, 2, 0, 0, 0] };
/** Each grip on a guitar whose strings all sound `cents` off 440, rendered once. */
const strums = (cents: number) => Object.values(GRIPS).map((grip) => plucked(grip, 1, Object.fromEntries(grip.map((_, s) => [s, cents])), 1.6));
/** The first chord named in each strum. */
const named = (audio: Float32Array[], up: number, refHz: number) =>
  audio.map((x) => {
    const h = micHearer(NAMES, { up, refHz });
    for (let i = 0; i < x.length; i += 1024) for (const heard of h.hear(x.subarray(i, i + 1024), RATE)) if (heard.chord) return heard.chord;
    return null;
  });

// 430 Hz is 40 cents flat, and a guitar tuned with the tuner can sit another 12 off.
const LOW = strums(1200 * Math.log2(430 / 440) - 12);
const DOWN = strums(-100);

it("hears chords on a guitar tuned to the tuner's own A4", { timeout: 30_000 }, () => {
  expect(named(LOW, 0, 430)).toEqual(Object.keys(GRIPS));
  expect(named(LOW, 0, 440)).not.toEqual(Object.keys(GRIPS));
});

it('hears chords on a guitar tuned half a step down', { timeout: 30_000 }, () => {
  expect(named(DOWN, -1, 440)).toEqual(Object.keys(GRIPS));
});
