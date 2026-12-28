// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { useRiffClock, type RiffTempo } from './riffClock';

/** A context clock the test moves by hand, recording every click booked on it. */
const clock = { t: 10, clicks: [] as number[] };
vi.mock('./browser', () => ({
  audioInput: {
    get clock() {
      return { now: () => clock.t, latency: () => 0, click: (at: number) => (clock.clicks.push(at), () => undefined) };
    },
  },
}));

const seen: ({ pos: number; stalled: boolean; exact: (t?: number) => number } | null)[] = [];
let mounted: ReturnType<typeof mount> | null = null;
function Probe({ tempo }: { tempo: RiffTempo }) {
  seen.push(useRiffClock(true, tempo, 0));
  return null;
}
// Spider's shape: a click a quarter (two eighth slots), a bar of count-in.
const at = (bpm: number, keepPhase: boolean): RiffTempo => ({ slotSec: 60 / bpm / 2, span: [0, 16], clickEvery: 2, bar: 16, countIn: 4, click: true, keepPhase });

function play(sec: number) {
  const end = clock.t + sec;
  while (clock.t < end) {
    clock.t += 0.025;
    act(() => void vi.advanceTimersByTime(25));
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  clock.t = 10;
  clock.clicks = [];
});
afterEach(() => {
  mounted?.unmount();
  mounted = null;
  vi.useRealTimers();
});

describe('useRiffClock', () => {
  it('keepPhase retunes the running click from its next beat: no new count-in, no gap or double', () => {
    mounted = mount(<Probe tempo={at(60, true)} />);
    play(6);
    const before = clock.clicks.length;
    const last = clock.clicks.at(-1) ?? NaN;
    const pos = seen.at(-1)?.pos ?? NaN;
    mounted?.render(<Probe tempo={at(120, true)} />);
    play(3);
    const after = clock.clicks.slice(before);
    // The first new click lands one old beat after the last booked one, then every half second.
    expect(after[0]).toBeCloseTo(last + 1, 6);
    after.forEach((t, i) => i > 0 && expect(t - (after[i - 1] ?? NaN)).toBeCloseTo(0.5, 6));
    // The playhead carried on past the count-in rather than going back below zero.
    expect(pos).toBeGreaterThan(0);
    expect(seen.at(-1)?.pos ?? -1).toBeGreaterThan(pos);
  });

  it('times a note before two quick steps at the tempo the click was playing then', () => {
    mounted = mount(<Probe tempo={at(60, true)} />);
    play(6.1);
    const last = clock.clicks.at(-1) ?? NaN;
    mounted.render(<Probe tempo={at(65, true)} />);
    play(0.025);
    mounted.render(<Probe tempo={at(70, true)} />);
    play(2);
    const change = last + 1;
    const exact = seen.at(-1)?.exact ?? (() => NaN);
    // One 60 bpm beat (two slots) before the change, the playhead was two slots behind it.
    expect((exact(change) - exact(change - 1) + 16) % 16).toBeCloseTo(2, 6);
  });

  it('places a time in slots that run on over the laps', () => {
    mounted = mount(<Probe tempo={at(60, true)} />);
    // Four count-in beats and 0.12 s before the first slot, then half a second a slot: one lap of 16 slots is 8 s.
    play(14);
    const first = 10 + 0.12 + 4;
    const exact = seen.at(-1)?.exact ?? (() => NaN);
    expect(exact(first + 1)).toBeCloseTo(2, 6);
    expect(exact(first + 9)).toBeCloseTo(18, 6);
  });

  it('without keepPhase a new tempo still restarts the take with its count-in', () => {
    mounted = mount(<Probe tempo={at(60, false)} />);
    play(6);
    mounted?.render(<Probe tempo={at(120, false)} />);
    play(0.1);
    expect(seen.at(-1)?.pos ?? 0).toBeLessThan(0);
  });

  it('says so when the audio clock stops, and takes it back when it runs again', () => {
    mounted = mount(<Probe tempo={at(60, true)} />);
    play(1);
    expect(seen.at(-1)?.stalled).toBe(false);
    act(() => void vi.advanceTimersByTime(1600));
    expect(seen.at(-1)?.stalled).toBe(true);
    play(0.1);
    expect(seen.at(-1)?.stalled).toBe(false);
  });
});
