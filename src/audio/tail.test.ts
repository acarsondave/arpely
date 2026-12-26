import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let tail: typeof import('./tail');
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  tail = await import('./tail');
});
afterEach(() => void vi.useRealTimers());

it('keeps the mic deaf until a line cut short has left the room, and no longer', () => {
  expect(tail.inTail(5, 5)).toBe(false);
  tail.cutShort();
  expect([tail.inTail(5, 5), tail.inTail(5.39, 5.39), tail.inTail(5.41, 5)]).toEqual([true, true, false]);
  vi.advanceTimersByTime(410);
  expect(tail.inTail(5.41, 5.41)).toBe(false);
  // Sound a busy page is handed late is judged by when the mic took it in.
  expect(tail.inTail(5.2, 5.41)).toBe(true);
});

it('waits longer for a speaker that says it is slower, and a second cut never shortens it', () => {
  tail.cutShort(0.6);
  tail.cutShort();
  expect([tail.inTail(5.69, 5), tail.inTail(5.71, 5)]).toEqual([true, false]);
});
