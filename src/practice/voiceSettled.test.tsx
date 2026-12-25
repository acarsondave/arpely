// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import { COUNT_STEP_MS, SAY_MS, skippedTalk, useVoiceSettled } from './intro';

let known = false;
let checked = true;
const readers = new Set<() => void>();
// A real external store, so the stored choice can arrive while the hook is mounted and re-render it.
vi.mock('../app/coachVoice', async () => {
  const { useSyncExternalStore } = await import('react');
  const subscribe = (f: () => void) => {
    readers.add(f);
    return () => void readers.delete(f);
  };
  return { coachVoice: { useKnown: () => useSyncExternalStore(subscribe, () => known) } };
});
// The saved voices' check, on the same store: it can land after the choice does.
vi.mock('../app/coachVoices', async () => {
  const { useSyncExternalStore } = await import('react');
  const subscribe = (f: () => void) => {
    readers.add(f);
    return () => void readers.delete(f);
  };
  return { useVoicesChecked: () => useSyncExternalStore(subscribe, () => checked) };
});
const read = () => {
  known = true;
  readers.forEach((f) => f());
};
const check = () => {
  checked = true;
  readers.forEach((f) => f());
};

beforeEach(() => {
  vi.useFakeTimers();
  known = false;
  checked = true;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useVoiceSettled', () => {
  it('waits for the stored voice choice, at most a second', () => {
    const settled = mountHook(useVoiceSettled);
    expect(settled.current()).toBe(false);
    act(() => vi.advanceTimersByTime(999));
    expect(settled.current()).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(settled.current()).toBe(true);
    settled.unmount();
  });

  it('goes ahead as soon as the stored choice arrives, before the cap', () => {
    const settled = mountHook(useVoiceSettled);
    act(() => vi.advanceTimersByTime(300));
    expect(settled.current()).toBe(false);
    act(read);
    expect(settled.current()).toBe(true);
    settled.unmount();
  });

  it('waits for the saved voices to be checked too, and the cap still releases it', () => {
    known = true;
    checked = false;
    const late = mountHook(useVoiceSettled);
    expect(late.current()).toBe(false);
    act(check);
    expect(late.current()).toBe(true);
    late.unmount();
    checked = false;
    const stuck = mountHook(useVoiceSettled);
    act(() => vi.advanceTimersByTime(999));
    expect(stuck.current()).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(stuck.current()).toBe(true);
    stuck.unmount();
  });

  it('goes ahead at once when the choice is already read', () => {
    known = true;
    const settled = mountHook(useVoiceSettled);
    expect(settled.current()).toBe(true);
    settled.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('skippedTalk', () => {
  it('cuts skipped lines to the stand-in, never into the past, so the beats after it keep their step', () => {
    expect(skippedTalk(6000, 300)).toBe(SAY_MS);
    // Reported late: the count starts from now, and its beats still follow COUNT_STEP_MS apart from there.
    const late = skippedTalk(6000, 4100) ?? 0;
    expect(late).toBe(4100);
    const beats = [0, 1, 2, 3].map((n) => late + n * COUNT_STEP_MS);
    expect(beats.slice(1).map((b, i) => b - (beats[i] ?? 0))).toEqual([COUNT_STEP_MS, COUNT_STEP_MS, COUNT_STEP_MS]);
    // After the talk is over, or with nothing longer than the stand-in, nothing moves.
    expect(skippedTalk(6000, 6000)).toBeNull();
    expect(skippedTalk(SAY_MS, 100)).toBeNull();
  });
});
