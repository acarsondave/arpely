import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clickWave } from './click';
import { hearDelay } from './hearDelay';
import type { Graph } from './strumGrid';

const SR = 48_000;
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Runs the check in a room where the mic hears each click `delay` later at `gain`, from the `from`th on. */
function check({ delay, gain, from = 0 }: { delay: number; gain: number; from?: number }) {
  let now = 0;
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5;
  const mic = new Float32Array(SR * 25).map(() => rnd() * 0.002);
  const wave = clickWave(SR);
  let hear: (block: Float32Array, rate: number, at: number) => void = () => {};
  let booked = 0;
  const graph = {
    sampleRate: SR,
    now: () => now,
    latency: () => null,
    click: (at: number) => {
      if (booked++ >= from) {
        const from = Math.round((at + delay) * SR);
        wave.forEach((v, i) => void (mic[from + i] = (mic[from + i] ?? 0) + v * gain));
      }
      return () => {};
    },
  } as unknown as Graph;
  const done = vi.fn();
  hearDelay(graph, { onBlock: (f) => ((hear = f), () => void (hear = () => {})) }, { click: () => {}, done });
  while (!done.mock.calls.length && now < 24) {
    const at = now;
    now += 1024 / SR;
    vi.advanceTimersByTime(25);
    hear(mic.subarray(Math.round(at * SR), Math.round(now * SR)), SR, at);
  }
  return { delay: done.mock.calls[0]?.[0] as number | null | undefined, sec: now, times: done.mock.calls.length };
}

it.each([0.04, 0.1, 0.2, 0.33])('measures headphones %f s late in about eight seconds', (delay) => {
  const heard = check({ delay, gain: 0.05 });
  expect(heard.delay).toBeCloseTo(delay, 2);
  expect(heard.sec).toBeLessThan(9.5);
});

it.each([0.43, 0.5, 0.6, 1])('finds nothing in headphones %f s late, rather than a short delay that is wrong', (delay) => {
  expect(check({ delay, gain: 0.05 }).delay).toBeNull();
});

it('still finds it when the headphones reach the mic only after six seconds', () => {
  expect(check({ delay: 0.2, gain: 0.05, from: 13 }).delay).toBeCloseTo(0.2, 2);
});

it('gives up after twenty seconds of clicks nobody holds to the mic, and says so once', () => {
  const heard = check({ delay: 0.2, gain: 0 });
  expect([heard.delay, heard.times]).toEqual([null, 1]);
  expect(heard.sec).toBeGreaterThan(18);
});
