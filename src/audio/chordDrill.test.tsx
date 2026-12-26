// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import { useChordDrill } from './chordDrill';

// Fixture mode: G opens, then a D strum with the open A ringing (close, a chord tone), on a 100 ms clock.
vi.mock('./browser', () => ({ audioInput: { onBlock: () => () => {} }, inputScript: { device: 'test', level: 0, strums: ['G', '~D:1+'], strumEvery: 100 } }));
vi.mock('./drillRecord', () => {
  const log = { mark() {}, strum() {}, block() {} };
  const rec = { log, start: () => log };
  return { useDrillRecord: () => rec };
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  // Unmounted here, so a failed assertion can't leave a drill and its timers running into the next test.
  mounted?.unmount();
  mounted = undefined;
  vi.useRealTimers();
});

let mounted: { unmount: () => void } | undefined;

/** Mounts a running drill and plays both scripted strums: the tip is up. `stop()` stops it listening. */
function closeStrum() {
  let running = true;
  const hook = mountHook(() => useChordDrill(['G', 'D'], { pitch: { up: 0, refHz: 440 }, mode: 'changes', running, epoch: 0 }));
  mounted = hook;
  act(() => vi.advanceTimersByTime(200));
  expect(hook.current().tip).toMatchObject({ kind: 'almost', fix: 'mute', strings: ['A'], at: [1], chord: 'D' });
  const stop = () => {
    running = false;
    hook.rerender();
  };
  return { ...hook, stop };
}

describe('useChordDrill tip', () => {
  it('clears the tip when its time runs out', () => {
    const h = closeStrum();
    act(() => vi.advanceTimersByTime(2399));
    expect(h.current().tip).toBeDefined();
    act(() => vi.advanceTimersByTime(1));
    expect(h.current().tip).toBeUndefined();
  });

  // Pause and a lost mic both stop the drill the same way: Chords runs it only while running and live.
  it('clears the tip at once when the drill stops listening, and leaves no timer behind', () => {
    const h = closeStrum();
    h.stop();
    expect(h.current().tip).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});
