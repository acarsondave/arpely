// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDayKey } from './day';
import { mountHook } from './testDom';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useDayKey', () => {
  it('turns over at local midnight on a screen left open', () => {
    vi.setSystemTime(new Date(2026, 11, 8, 23, 59, 59));
    const day = mountHook(useDayKey);
    expect(day.current()).toBe('2026-12-08');
    act(() => vi.advanceTimersByTime(999));
    expect(day.current()).toBe('2026-12-08');
    act(() => vi.advanceTimersByTime(1));
    expect(day.current()).toBe('2026-12-09');
    // And again the next night: the timer re-arms for the following midnight.
    act(() => vi.advanceTimersByTime(24 * 3_600_000));
    expect(day.current()).toBe('2026-12-10');
    day.unmount();
  });

  it('catches up when a throttled background tab comes back', () => {
    vi.setSystemTime(new Date(2026, 11, 8, 22));
    const day = mountHook(useDayKey);
    // The clock moves on but the timer never fired, as in a throttled tab.
    vi.setSystemTime(new Date(2026, 11, 9, 9));
    expect(day.current()).toBe('2026-12-08');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(day.current()).toBe('2026-12-09');
    day.unmount();
  });

  it('leaves no midnight timer behind once unmounted', () => {
    const day = mountHook(useDayKey);
    expect(vi.getTimerCount()).toBe(1);
    day.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
