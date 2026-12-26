import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newGrid, runGrid, type Graph, type Grid } from './strumGrid';

/** Strums the ear reports with the next block, as mic times, and the latency it has found. */
const ear = vi.hoisted(() => ({ strums: [] as number[], latency: 0.05 as number | null }));
vi.mock('./groove', () => ({
  ClickEar: class {
    deaf = false;
    get latency() { return ear.latency; }
    gap() {}
    expect() {}
    push() {}
  },
  StrumEar: class { push() { return ear.strums.splice(0); } },
}));

const BEAT = 0.6;
let now = 0;
beforeEach(() => { vi.useFakeTimers(); now = 0; ear.latency = 0.05; });
afterEach(() => vi.useRealTimers());

/** Runs a stretch of the grid with `perClick` slots to a click; `heard` collects each strum's slot. */
function play(grid: Grid, heard: number[], perClick = 2) {
  type Listener = (b: Float32Array, rate: number, at: number) => void;
  // Keeps its listener on itself, as the app's mic does.
  const mic = { block: (() => {}) as Listener, onBlock(cb: Listener) { this.block = cb; return () => {}; } };
  const graph = { sampleRate: 48000, now: () => now, click: () => () => {}, latency: () => null } as unknown as Graph;
  const slot = (t: number) => Math.round(((t - grid.start) / BEAT) * perClick) + 0; // + 0: no -0
  const stop = runGrid(graph, mic, grid, { beat: BEAT, bar: 4, perClick }, {
    strum: (t) => heard.push(slot(t)),
    replace: (all) => heard.splice(0, heard.length, ...all.map(slot)),
    tick: () => {},
  });
  const to = (t: number) => { for (; now < t; now += 0.01) vi.advanceTimersByTime(10); };
  /** A strum `off` seconds from its slot, reported 40 ms after it is played. */
  const strum = (at: number, off = 0) => {
    const played = grid.start + (at * BEAT) / perClick + off + 0.05;
    to(played + 0.04);
    ear.strums = [played];
    mic.block(new Float32Array(512), 48000, now);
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
