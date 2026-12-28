import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { schedule } from './clickRun';
import { countInto } from './countedIn';

const START = 1_000_000;
/** Books a metronome at 60 a minute on a clock whose speaker is `late` seconds behind, and returns when its first clicks are heard, in ms. */
function heard(late: number, forMs = 2500): number[] {
  const clicks: number[] = [];
  const stop = schedule({ now: () => performance.now() / 1000, latency: () => late, click: (at) => (clicks.push(Math.round((at + late) * 1000)), () => undefined) }, () => ({ bpm: 60, beats: 4 }), 'strum', () => undefined);
  vi.advanceTimersByTime(forMs);
  stop();
  return clicks;
}

beforeEach(() => void vi.useFakeTimers({ now: START }));
afterEach(() => void vi.useRealTimers());

it.each([0, 0.2])('puts the first click on the beat a count led to, and the rest after it, with a speaker %f s late', (late) => {
  const t0 = performance.now();
  countInto(START + 300);
  expect(heard(late).slice(0, 3).map((t) => Math.round(t - t0))).toEqual([300, 1300, 2300]);
});

it('joins on the next beat when the drill opened too late for it', () => {
  const t0 = performance.now();
  countInto(START - 100);
  expect(Math.round((heard(0)[0] ?? 0) - t0)).toBe(900);
});

it('starts at once when no count led here', () => {
  const t0 = performance.now();
  countInto(START - 60_000);
  expect(Math.round((heard(0)[0] ?? 0) - t0)).toBe(120);
});
