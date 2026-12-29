import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newGrid, runGrid, type Graph, type Grid } from './strumGrid';

/** Strums the ear reports with the next block, as mic times, and the latency it has found. */
const ear = vi.hoisted(() => ({ strums: [] as number[], latency: 0.05 as number | null, deaf: false }));
const media = vi.hoisted(() => { const target = new EventTarget(); vi.stubGlobal('navigator', { mediaDevices: target }); return target; });
vi.mock('./groove', async (real) => ({
  ...(await real<object>()),
  ClickEar: class {
    doubt: boolean;
    constructor(_rate: number, _beat: number, { doubt = false } = {}) { this.doubt = doubt; }
    get deaf() { return this.doubt || ear.deaf; }
    get latency() { return ear.latency; }
    gap() {}
    expect() {}
    push() {}
  },
  StrumEar: class { push() { return ear.strums.splice(0); } },
}));

const BEAT = 0.6;
let now = 0;
beforeEach(() => { vi.useFakeTimers(); now = 0; ear.latency = 0.05; ear.deaf = false; });
afterEach(() => vi.useRealTimers());

/** Runs a stretch of the grid with `perClick` slots to a click; `heard` collects each strum's slot. */
function play(grid: Grid, heard: number[], perClick = 2, said: number | null = null, clicks: string[] = [], lags: number[] = [], headphones = false, measured: () => number | null = () => null) {
  type Listener = (b: Float32Array, rate: number, at: number) => void;
  // Keeps its listener on itself, as the app's mic does.
  const mic = { block: (() => {}) as Listener, onBlock(cb: Listener) { this.block = cb; return () => {}; } };
  const graph = { sampleRate: 48000, now: () => now, click: () => () => {}, latency: () => said } as unknown as Graph;
  const slot = (t: number) => Math.round(((t - grid.start) / BEAT) * perClick) + 0; // + 0: no -0
  const stop = runGrid(graph, mic, grid, { beat: BEAT, bar: 4, perClick, plays: () => true }, {
    headphones,
    measured,
    strum: (t) => heard.push(slot(t)),
    replace: (all) => heard.splice(0, heard.length, ...all.map(slot)),
    tick: (_now, latency, click) => { clicks.push(click); lags.push(latency); },
  });
  const to = (t: number) => { for (; now < t; now += 0.01) vi.advanceTimersByTime(10); };
  /** A strum `off` seconds from its slot, reported 40 ms after it is played. */
  const strum = (at: number, off = 0) => {
    const played = grid.start + (at * BEAT) / perClick + off + 0.05;
    to(played + 0.04);
    ear.strums = [played];
    mic.block(new Float32Array(512), 48000, now);
    // The mic goes on after a strum, and that is when the strums so far are asked for the delay.
    mic.block(new Float32Array(512), 48000, now + 0.01);
  };
  return { to, strum, stop };
}

it('keeps up strums that land late, before the next click is booked', () => {
  const heard: number[] = [];
  const { strum } = play(newGrid('a'), heard);
  for (const [i, off] of [-0.06, -0.02, 0.005, 0.02, 0.06].entries()) strum(i * 2 + 1, off);
  expect(heard).toEqual([1, 3, 5, 7, 9]);
});

it('counts a strum well ahead of its click once, when that click is booked, and never if the take stops first', () => {
  const heard: number[] = [];
  const grid = newGrid('a');
  const run = play(grid, heard, 1);
  run.strum(0);
  run.strum(2, -0.28);
  expect(heard).toEqual([0]);
  run.to(now + 0.3);
  expect(heard).toEqual([0, 2]);
  run.strum(4, -0.28);
  run.stop();
  expect(heard).toEqual([0, 2]);
});

it('leaves out strums from before the first click of the take and of a resume, and keeps the count across the pause', () => {
  const heard: number[] = [];
  const grid = newGrid('a');
  const first = play(grid, heard);
  first.strum(-1, 0.05);
  first.strum(0);
  first.strum(2);
  first.stop();
  const booked = grid.booked;
  now += 5;
  const second = play(grid, heard);
  second.strum(booked * 2 - 1);
  second.strum(booked * 2, 0.02);
  expect(heard).toEqual([0, 2, booked * 2]);
});

it('places the whole take again when the latency is found, each strum once', () => {
  ear.latency = null;
  const heard: number[] = [];
  const { strum, to } = play(newGrid('a'), heard);
  strum(0);
  strum(1, 0.02);
  expect(heard).toEqual([]);
  ear.latency = 0.05;
  strum(3, 0.02);
  to(now + 2);
  expect(heard).toEqual([0, 1, 3]);
});

it.each([0.02, null])('works out the delay of headphones the mic can’t hear, and places the take again (browser says %s)', (said) => {
  Object.assign(ear, { latency: null, deaf: true });
  const heard: number[] = [];
  const clicks: string[] = [];
  const { strum, to } = play(newGrid('a'), heard, 1, said, clicks);
  // `strum` allows 50 ms for the way back; these take 150 more.
  for (let i = 0; i < 14; i++) strum(i, 0.15);
  to(now + 1);
  expect(heard).toEqual(Array.from({ length: 14 }, (_, i) => i));
  expect(clicks.at(-1)).toBe('heard');
  // The next take starts with the delay, and lets go of it when its own strums say otherwise.
  Object.assign(ear, { latency: null, deaf: false });
  const lags: number[] = [];
  const again = play(newGrid('b'), [], 1, said, [], lags);
  expect(lags.at(-1)).toBeCloseTo(0.2, 2);
  ear.deaf = true;
  again.strum(0);
  again.to(now + 0.1);
  expect(lags.at(-1)).toBeCloseTo(0.2, 2);
  for (let i = 1; i < 13; i++) again.strum(i);
  again.to(now + 0.1);
  // The strums land on the browser's figure now; without one they are the only word there is.
  expect(lags.at(-1)).toBeCloseTo(said ?? 0.05, 2);
  // A click the ear does hear, however late, outranks the strums.
  ear.latency = 0.12;
  again.to(now + 0.1);
  again.strum(14);
  expect(lags.at(-1)).toBeCloseTo(0.12, 2);
});

it('drops the strums’ delay for a click the mic hears after all, and other headphones for the next take', () => {
  const late = () => { for (let i = 0; i < 14; i++) take.strum(i, 0.15); take.to(now + 0.1); };
  const lags: number[] = [];
  const next = () => { const seen: number[] = []; play(newGrid('n'), [], 1, 0.02, [], seen); return seen.at(-1); };
  Object.assign(ear, { latency: null, deaf: true });
  let take = play(newGrid('a'), [], 1, 0.02, [], lags);
  late();
  expect(lags.at(-1)).toBeCloseTo(0.2, 2);
  ear.latency = 0.12;
  take.strum(15);
  take.to(now + 0.1);
  expect(lags.at(-1)).toBeCloseTo(0.12, 2);
  Object.assign(ear, { latency: null, deaf: false });
  expect(next()).toBe(0.02);

  ear.deaf = true;
  take = play(newGrid('b'), [], 1, 0.02, [], lags);
  late();
  ear.deaf = false;
  expect(next()).toBeCloseTo(0.2, 2);
  media.dispatchEvent(new Event('devicechange'));
  expect(next()).toBe(0.02);
});

it('waits for nothing in headphones: the click counts from the first beat, and so does the last take’s delay', () => {
  Object.assign(ear, { latency: null, deaf: false });
  const heard: number[] = [];
  const clicks: string[] = [];
  const take = play(newGrid('a'), heard, 1, 0.02, clicks, [], true);
  take.strum(0);
  expect([heard, new Set(clicks)]).toEqual([[0], new Set(['heard'])]);
  for (let i = 1; i < 13; i++) take.strum(i, 0.15);
  take.to(now + 0.1);
  const lags: number[] = [];
  const next = play(newGrid('b'), [], 1, 0.02, [], lags, true);
  for (let i = 0; i < 11; i++) next.strum(i, 0.15);
  next.to(now + 0.1);
  expect([Math.min(...lags), Math.max(...lags)]).toEqual([expect.closeTo(0.2, 2), expect.closeTo(0.2, 2)]);
});

it('holds a measured delay against strums that are all late: that is the player, not the headphones', () => {
  ear.latency = null;
  const lags: number[] = [];
  let delay: number | null = 0.2;
  const take = play(newGrid('a'), [], 1, 0.02, [], lags, true, () => delay);
  for (let i = 0; i < 26; i++) {
    // Forgotten halfway: the take in hand keeps it.
    if (i === 13) delay = null;
    take.strum(i, 0.28);
  }
  take.to(now + 0.1);
  expect([lags[0], lags.at(-1)]).toEqual([0.2, 0.2]);
});
