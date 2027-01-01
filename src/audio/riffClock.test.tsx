// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { useRiffClock, type RiffTempo } from './riffClock';

/** A context clock the test moves by hand, recording every click booked on it. */
const clock = { t: 10, clicks: [] as number[], drums: [] as { at: number; drum: string }[] };
vi.mock('./browser', () => ({
  audioInput: {
    get clock() {
      return { now: () => clock.t, latency: () => 0, click: (at: number) => (clock.clicks.push(at), () => undefined), drum: (at: number, drum: string) => {
        const hit = { at, drum };
        clock.drums.push(hit);
        return () => void clock.drums.splice(clock.drums.indexOf(hit), 1);
      } };
    },
  },
}));

const way = vi.hoisted(() => ({ round: 0, out: 0 }));
vi.mock('./headphonePair', () => ({ roundTrip: () => way.round, wayToEar: () => way.out }));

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
  clock.drums = [];
});
afterEach(() => {
  Object.assign(way, { round: 0, out: 0 });
  mounted?.unmount();
  mounted = null;
  vi.useRealTimers();
});

describe('useRiffClock', () => {
  it('in measured headphones places a note by the way round, and the playhead by the way to the ear', () => {
    Object.assign(way, { round: 0.3, out: 0.15 });
    mounted = mount(<Probe tempo={at(60, true)} />);
    play(8);
    const first = clock.clicks[4] ?? NaN; // The span starts after four clicks of count-in, half a second a slot.
    const now = seen.at(-1);
    expect(now?.exact(first + 0.3)).toBeCloseTo(0, 5);
    expect(now?.exact(first + 1.3)).toBeCloseTo(2, 5);
    expect(Math.abs((now?.pos ?? NaN) - (clock.t - 0.15 - first) / 0.5)).toBeLessThan(0.3);
  });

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

  it('counts in on the click and keeps time on the drums, with nothing left to sound once it is stopped', () => {
    mounted = mount(<Probe tempo={{ ...at(60, true), bar: 8, drums: true }} />);
    play(8.3);
    expect(clock.clicks).toHaveLength(4);
    const first = (clock.clicks[3] ?? NaN) + 1;
    const beats = clock.drums.filter((d) => d.drum !== 'hat');
    expect(beats.map((d) => d.drum)).toEqual(['kick', 'snare', 'kick', 'snare', 'kick']);
    beats.forEach((d, i) => expect(d.at).toBeCloseTo(first + i, 6));
    expect(clock.drums.filter((d) => d.drum === 'hat').map((d) => +(d.at - first).toFixed(3))).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5]);
    mounted.unmount();
    mounted = null;
    expect(clock.drums.every((d) => d.at <= clock.t)).toBe(true);
  });

  it('starts the drums on one in every bar of three, and puts the last hat before a faster beat in its own beat', () => {
    const waltz = (bpm: number) => ({ ...at(bpm, true), span: [0, 12] as const, bar: 6, countIn: 0, drums: true });
    mounted = mount(<Probe tempo={waltz(60)} />);
    play(6.1);
    expect(clock.drums.filter((d) => d.drum !== 'hat').map((d) => d.drum)).toEqual(['kick', 'snare', 'snare', 'kick', 'snare', 'snare', 'kick']);
    clock.drums = [];
    mounted.render(<Probe tempo={waltz(120)} />);
    play(1.5);
    const [beat = NaN] = clock.drums.filter((d) => d.drum !== 'hat').map((d) => d.at);
    expect(clock.drums.filter((d) => d.drum === 'hat').slice(0, 3).map((d) => +(d.at - beat).toFixed(3))).toEqual([0, 0.25, 0.5]);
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
