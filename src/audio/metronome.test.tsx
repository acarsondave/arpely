// @vitest-environment happy-dom
import { act, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { useMetronome } from './metronome';

/** A context clock the test moves by hand, recording every click booked on it. */
const clock = { t: 10, clicks: [] as { at: number; accent: boolean; stopped?: boolean }[] };
vi.mock('./browser', () => ({
  useInputState: () => ({ status: 'live' }),
  audioInput: {
    get clock() {
      return { sampleRate: 48000, now: () => clock.t, latency: () => 0.02, click: (at: number, accent: boolean) => {
        const c: (typeof clock.clicks)[number] = { at, accent };
        clock.clicks.push(c);
        return () => void (c.stopped = true);
      } };
    },
  },
}));

let seen: (number | null)[] = [];
let mounted: { unmount: () => void }[] = [];
const show = (ui: ReactNode) => { const m = mount(ui); mounted.push(m); return m; };
function Probe({ on, bpm }: { on: boolean; bpm: number }) {
  seen.push(useMetronome(on, bpm, 4, 0));
  return null;
}

beforeEach(() => {
  vi.useFakeTimers();
  clock.t = 10;
  clock.clicks = [];
  seen = [];
});
afterEach(() => {
  for (const m of mounted) m.unmount();
  mounted = [];
  vi.useRealTimers();
});

/** Runs the scheduler for `sec` of context time with its timer firing every `jitter()` ms. */
function play(sec: number, jitter: () => number) {
  const end = clock.t + sec;
  while (clock.t < end) {
    const ms = jitter();
    clock.t += ms / 1000;
    act(() => void vi.advanceTimersByTime(ms));
  }
}

describe('useMetronome timing', () => {
  it('books every click on the beat grid, to the sample, however late the timer fires', () => {
    show(<Probe on bpm={90} />);
    let k = 0;
    // A busy page: the 25 ms timer fires anywhere from on time to 4x late.
    play(8, () => [25, 60, 33, 100, 25, 47][k++ % 6] ?? 25);
    const beat = 60 / 90;
    const first = clock.clicks[0]?.at ?? NaN;
    expect(clock.clicks.length).toBeGreaterThanOrEqual(11);
    clock.clicks.forEach((c, i) => {
      // Within one sample at 48 kHz of where the grid says.
      expect(Math.abs(c.at - (first + i * beat))).toBeLessThan(1 / 48000);
      expect(c.accent).toBe(i % 4 === 0);
    });
    // Booked ahead of time, never in the past.
    expect(first).toBeGreaterThan(10);
  });

  it('skips clicks a stalled timer missed instead of firing them as a burst', () => {
    show(<Probe on bpm={120} />);
    play(1, () => 25);
    const before = clock.clicks.length;
    clock.t += 3; // the tab slept for three seconds
    act(() => void vi.advanceTimersByTime(25));
    const late = clock.clicks.slice(before);
    expect(late.every((c) => c.at >= clock.t)).toBe(true);
    expect(late.length).toBeLessThanOrEqual(1);
  });

  it('reports the beat as heard and goes quiet when switched off', () => {
    const m = show(<Probe on bpm={60} />);
    play(2.5, () => 25);
    expect(seen.filter((b) => b !== null)).toContain(1);
    const n = clock.clicks.length;
    m.render(<Probe on={false} bpm={60} />);
    play(2, () => 25);
    expect(clock.clicks.length).toBe(n);
    expect(seen.at(-1)).toBeNull();
  });

  it('keeps the bar in place through a tempo change and cancels booked clicks when stopped', () => {
    const m = show(<Probe on bpm={60} />);
    play(2.05, () => 25);
    const before = clock.clicks.length;
    m.render(<Probe on bpm={120} />);
    play(3, () => 25);
    const gaps = clock.clicks.slice(0, before + 3).map((c, i, all) => (i ? c.at - (all[i - 1]?.at ?? 0) : 0)).slice(1);
    // Old tempo up to the change, the new one after, with no restart gap and no doubled click.
    expect(gaps.every((g) => Math.abs(g - 1) < 1e-6 || Math.abs(g - 0.5) < 1e-6)).toBe(true);
    clock.clicks.forEach((c, i) => expect(c.accent).toBe(i % 4 === 0));
    m.render(<Probe on={false} bpm={120} />);
    const ahead = clock.clicks.filter((c) => c.at > clock.t);
    expect(ahead.length).toBeGreaterThan(0);
    expect(ahead.every((c) => c.stopped)).toBe(true);
  });
});
