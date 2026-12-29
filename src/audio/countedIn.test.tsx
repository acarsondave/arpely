// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { schedule } from './clickRun';
import { countInto } from './countedIn';
import { useMetronome } from './metronome';
import { useRiffClock } from './riffClock';
import { newGrid, runGrid, type Graph } from './strumGrid';

const START = 1_000_000;
const clicks: number[] = [];
const io = vi.hoisted(() => ({ clock: null as unknown }));
vi.mock('./browser', () => ({ useInputState: () => ({ status: 'live' }), audioInput: { get clock() { return io.clock; } } }));
const way = vi.hoisted(() => ({ measured: null as number | null }));
vi.mock('./headphonePair', () => {
  const of = (graph: { latency: () => number | null }) => way.measured ?? graph.latency();
  return { roundTrip: of, wayToEar: of };
});

/** A clock whose speaker is `late` seconds behind; `clicks` gets when each is heard, in ms from the start. */
const clockOf = (late: number, t0 = performance.now()) =>
  ({ sampleRate: 48_000, now: () => performance.now() / 1000, latency: () => late, click: (at: number) => {
    const ms = Math.round((at + late) * 1000 - t0);
    clicks.push(ms);
    return () => void clicks.splice(clicks.indexOf(ms), 1);
  } }) as unknown as Graph;

const seen: number[] = [];
function Spider() {
  seen.push(useRiffClock(true, { slotSec: 0.5, span: [0, 8], clickEvery: 2, bar: 8, countIn: 4, click: true, keepPhase: true }, 0)?.pos ?? NaN);
  return null;
}
/** Every way a drill clicks, at 60 a minute; each returns its stop. */
const ways: Record<string, (late: number) => () => void> = {
  metronome: (late) => schedule(clockOf(late), () => ({ bpm: 60, beats: 4 }), 'strum', () => undefined),
  strums: (late) => runGrid(clockOf(late), { onBlock: () => () => undefined }, newGrid('a'), { beat: 1, bar: 4, perClick: 1, plays: () => true }, { strum: () => undefined, replace: () => undefined, tick: () => undefined }),
  spider: (late) => {
    io.clock = clockOf(late);
    const view = mount(<Spider />);
    return () => view.unmount();
  },
};
function heard(way: string, late = 0): number[] {
  const stop = ways[way]?.(late);
  vi.advanceTimersByTime(2500);
  stop?.();
  return clicks.slice(0, 3);
}

beforeEach(() => {
  vi.useFakeTimers({ now: START });
  clicks.length = 0;
});
afterEach(() => void vi.useRealTimers());

it.each(Object.keys(ways).flatMap((way) => [[way, 0], [way, 0.2]] as const))('%s: the first click is on the beat a count led to, with a speaker %f s late', (way, late) => {
  countInto(START + 350, true);
  expect(heard(way, late)).toEqual([350, 1350, 2350]);
});

it.each(Object.keys(ways))('%s: joins on the next beat when the drill opened too late for it', (way) => {
  countInto(START - 100, true);
  expect(heard(way)[0]).toBe(900);
});

it.each(Object.keys(ways))('%s: starts at once when no count led here, even just after one', (way) => {
  countInto(START - 700, true);
  expect(heard(way)[0]).toBe(120);
});

it.each([true, false])('spider: its own four clicks stand in for a count that was only seen (spoken: %s)', (spoken) => {
  countInto(START + 350, spoken);
  const stop = ways.spider?.(0);
  act(() => void vi.advanceTimersByTime(1000));
  // On the count's beat either way: the first note, or the first of four clicks before it.
  expect(clicks[0]).toBe(350);
  expect((seen.at(-1) ?? NaN) < 0).toBe(!spoken);
  stop?.();
});

it('spider: leaving before the first click takes it back', () => {
  countInto(START + 350, true);
  const stop = ways.spider?.(0);
  vi.advanceTimersByTime(100);
  stop?.();
  expect(clicks).toEqual([]);
});

function Drill() {
  useMetronome(true, 60, 4, 0);
  return null;
}
it.each([['metronome', <Drill key="m" />], ['spider', <Spider key="s" />]])('%s: in headphones measured 0.3 s late the first click still follows the spoken count, which leaves by the browser’s figure', (_, screen) => {
  way.measured = 0.3;
  countInto(START + 310, true);
  io.clock = clockOf(0.02);
  const view = mount(screen);
  act(() => void vi.advanceTimersByTime(1000));
  view.unmount();
  way.measured = null;
  expect(clicks[0]).toBe(310);
});
