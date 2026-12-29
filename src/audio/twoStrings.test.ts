// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import { heardIn } from './heard.fixture';
import { useHeardChord } from './heardChord';
import { plucked } from './pluckTone.fixture';
import { ProvenChords } from './struck';
import { RATE } from './strumTone.fixture';

const mic = vi.hoisted(() => ({ feed: null as ((block: Float32Array, rate: number) => void) | null }));
vi.mock('./browser', () => ({ audioInput: { micInfo: () => null, onBlock: (f: typeof mic.feed) => ((mic.feed = f), () => void (mic.feed = null)) }, inputScript: null }));

let mounted: { unmount: () => void } | undefined;
afterEach(() => mounted?.unmount());

/** What the ear quiz takes as answers when `frets` are plucked once. */
function answers(frets: number[], seed = 16) {
  const heard: string[] = [];
  mounted = mountHook(() => useHeardChord(true, ['F', 'G', 'Am', 'Em'], { up: 0, refHz: 440 }, (name) => void heard.push(name)));
  const audio = plucked(frets, 1, {}, 1.2, seed);
  for (let i = 0; i < audio.length; i += 1024) mic.feed?.(audio.subarray(i, i + 1024), RATE);
  mounted.unmount();
  return heard;
}

it('takes no answer from open G and B, heard as a G chord', () => {
  expect(heardIn(plucked([-1, -1, -1, 0, 0, -1], 1, {}, 1.2, 16)).some((h) => h.chord === 'G')).toBe(true);
  expect(answers([-1, -1, -1, 0, 0, -1])).toEqual([]);
});

it('takes a chord with any two strings muted', () => {
  for (const [a, b] of [[0, 1], [0, 5], [4, 5]]) expect(answers([3, 2, 0, 0, 0, 3].map((f, s) => (s === a || s === b ? -1 : f)))).toEqual(['G']);
});

it('leaves setup alone, where D7 with a string muted would stop counting', () => {
  const proven = new ProvenChords();
  expect(heardIn(plucked([-1, -1, 0, 2, 1, -1], 2, {}, 1.2, 16)).flatMap((h) => proven.take(h) ?? [])).toContain('D7');
});
