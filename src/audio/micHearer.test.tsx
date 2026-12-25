// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import { useHeardChord } from './heardChord';
import { plucked } from './pluckTone.fixture';
import { RATE } from './strumTone.fixture';

const mic = vi.hoisted(() => ({ device: '', feed: null as ((block: Float32Array, rate: number) => void) | null }));
vi.mock('./browser', () => ({
  audioInput: {
    micInfo: () => (mic.device ? { device: mic.device } : null),
    onBlock: (f: (block: Float32Array, rate: number) => void) => {
      mic.feed = f;
      return () => void (mic.feed = null);
    },
  },
  inputScript: null,
}));

const BLOCK = 1024;
const EM = [0, 2, 2, 0, 0, 0];

/** As a phone can hear it: the low strings far louder than the rest. */
function boomy(x: Float32Array): Float32Array {
  const k = 1 - Math.exp((-2 * Math.PI * 100) / RATE);
  let once = 0;
  let twice = 0;
  return x.map((v) => {
    once += k * (v - once);
    twice += k * (once - twice);
    return (v + 40 * twice) / 10;
  });
}

let hook: { unmount: () => void } | undefined;
afterEach(() => hook?.unmount());

/** One question of the ear quiz: a listener opens, `audio` is played, and it closes. */
function question(device: string, audio: Float32Array, swapTo = device): string[] {
  const got: string[] = [];
  mic.device = device;
  hook = mountHook(() => useHeardChord(true, ['Em', 'Dm'], 0, (c) => got.push(c)));
  mic.feed?.(audio.subarray(0, BLOCK), RATE);
  mic.device = swapTo;
  for (let i = BLOCK; i < audio.length; i += BLOCK) mic.feed?.(audio.subarray(i, i + BLOCK), RATE);
  hook.unmount();
  return got;
}

it('starts each question from what the last ones learned of the same microphone', () => {
  const strums = [12, 13, 15].map((seed) => boomy(plucked(EM, 1, {}, 1.3, seed)));
  for (const x of strums) expect(question(`new ${strums.indexOf(x)}`, x)).toEqual([]);
  question('phone', boomy(plucked(EM, 6, {}, 2.6)));
  for (const x of strums) expect(question('phone', x)).toEqual(['Em']);
  expect(question('another', boomy(plucked(EM, 1, {}, 1.3, 12)))).toEqual([]);
});

it('takes no answer from a thump on the guitar while a chord still rings', () => {
  for (const seed of [11, 12, 13, 14]) {
    question('thumped', boomy(plucked(EM, 6, {}, 2.6)));
    const strum = boomy(plucked(EM, 1, {}, 1.8, seed));
    const loudest = strum.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    const ringing = strum.slice(Math.round(0.6 * RATE));
    const thump = (i: number) => (i < 0 ? 0 : loudest * Math.sin((2 * Math.PI * 95 * i) / RATE) * Math.exp(-i / (0.03 * RATE)));
    expect(question('thumped', ringing.map((v, i) => v + thump(i - 0.4 * RATE)))).toEqual([]);
  }
});

it('keeps nothing learned across a change of microphone, or before the microphone is known', () => {
  const strum = boomy(plucked(EM, 1, {}, 1.3, 12));
  const playing = boomy(plucked(EM, 6, {}, 2.6));
  question('headset', playing, 'built in');
  expect(question('headset', strum)).toEqual([]);
  expect(question('built in', strum)).toEqual([]);
  question('built in', playing);
  question('headset', strum, 'built in');
  expect(question('built in', strum)).toEqual(['Em']);
  question('', playing);
  expect(question('', strum)).toEqual([]);
});
