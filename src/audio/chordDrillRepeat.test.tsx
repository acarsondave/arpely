// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import { useChordDrill } from './chordDrill';

const input = vi.hoisted(() => ({ strums: [] as string[] }));
vi.mock('./browser', () => ({ audioInput: { onBlock: () => () => {} }, inputScript: { device: 'test', level: 0, strumEvery: 100, get strums() { return input.strums; } } }));
vi.mock('./scriptedStrum', () => ({ scriptedStrum: (i: number, chord: string) => ({ at: i * 0.1, chord, source: 'strike', grade: 'clean' }) }));
vi.mock('./drillRecord', () => {
  const log = { mark() {}, strum() {}, block() {} };
  const rec = { log, start: () => log };
  return { useDrillRecord: () => rec };
});

let running = true;
let hook: ReturnType<typeof mountHook<ReturnType<typeof useChordDrill>>>;
const drill = (strums: string[]) => {
  input.strums = strums;
  running = true;
  hook = mountHook(() => useChordDrill(['G'], { pitch: { up: 0, refHz: 440 }, mode: 'clean', running, epoch: 0 }));
};
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  hook.unmount();
  vi.useRealTimers();
});

it('clears a wrong flash when the right shape follows, though it is too soon to count again', () => {
  drill(['G', 'A', 'G']);
  act(() => vi.advanceTimersByTime(200));
  expect(hook.current()).toMatchObject({ fx: 'wrong', heardAs: 'A', count: 1 });
  act(() => vi.advanceTimersByTime(100));
  expect(hook.current()).toMatchObject({ fx: 'listening', heardAs: undefined, shown: 'G', count: 1 });
});

it('leaves a right verdict up for its full hold when the same shape comes again', () => {
  drill(['G', 'G']);
  act(() => vi.advanceTimersByTime(250));
  expect(hook.current()).toMatchObject({ fx: 'heard', count: 1 });
  act(() => vi.advanceTimersByTime(500));
  expect(hook.current()).toMatchObject({ fx: 'heard', count: 1 });
  act(() => vi.advanceTimersByTime(100));
  expect(hook.current().fx).toBe('listening');
});

it('counts the first scripted strum after a pause: its clock starts again at 0', () => {
  drill(['G']);
  act(() => vi.advanceTimersByTime(100));
  running = false;
  hook.rerender();
  running = true;
  hook.rerender();
  act(() => vi.advanceTimersByTime(100));
  expect(hook.current().count).toBe(2);
});
