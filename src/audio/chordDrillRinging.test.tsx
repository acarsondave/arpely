// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import { useChordDrill } from './chordDrill';

const script = vi.hoisted(() => ['G', 'D']);

// Fixture mode: G opens, then a D the engine accepted over its ringing open A, on a 100 ms clock.
vi.mock('./browser', () => ({ audioInput: { onBlock: () => () => {} }, inputScript: { device: 'test', level: 0, strums: script, strumEvery: 100 } }));
vi.mock('./scriptedStrum', () => {
  const ringing = { chord: 'D', toneOnly: true, suspects: [{ string: 1, midi: 45, kind: 'extra', confidence: 1 }] };
  return { scriptedStrum: (at: number, chord: string) => ({ at, chord, source: 'strike', grade: chord === 'D' ? 'partial' : 'clean', ...(chord === 'D' && { ringing }) }) };
});
vi.mock('./drillRecord', () => {
  const log = { mark() {}, strum() {}, block() {} };
  const rec = { log, start: () => log };
  return { useDrillRecord: () => rec };
});

let mounted: { unmount: () => void } | undefined;
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  vi.useRealTimers();
});

it.each([
  ['standard', 1, 'counted'],
  ['strict', 0, 'almost'],
] as const)('on %s, a D over the open A counts %i and names the string to mute', (matching, count, kind) => {
  const h = mountHook(() => useChordDrill(['G', 'D'], { pitch: { up: 0, refHz: 440 }, mode: 'changes', matching, running: true, epoch: 0 }));
  mounted = h;
  act(() => vi.advanceTimersByTime(200));
  expect(h.current()).toMatchObject({ count, tip: { kind, fix: 'mute', strings: ['A'], at: [1], chord: 'D' } });
  act(() => vi.advanceTimersByTime(2400));
  expect(h.current().tip).toBeUndefined();
});

it('says nothing about a string on the strum that only opens the drill', () => {
  script.reverse();
  const h = mountHook(() => useChordDrill(['G', 'D'], { pitch: { up: 0, refHz: 440 }, mode: 'changes', matching: 'strict', running: true, epoch: 0 }));
  mounted = h;
  act(() => vi.advanceTimersByTime(100));
  script.reverse();
  expect(h.current()).toMatchObject({ count: 0, shown: 'D' });
  expect(h.current().tip).toBeUndefined();
});
