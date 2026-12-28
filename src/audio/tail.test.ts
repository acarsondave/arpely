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
  expect([tail.inTail(5, 5), tail.inTail(5.49, 5.49), tail.inTail(5.51, 5)]).toEqual([true, true, false]);
  vi.advanceTimersByTime(510);
  expect(tail.inTail(5.51, 5.51)).toBe(false);
  // Sound a busy page is handed late is judged by when the mic took it in.
  expect(tail.inTail(5.2, 5.51)).toBe(true);
});

it('waits longer for a speaker that says it is slower, and a second cut never shortens it', () => {
  tail.cutShort(0.6);
  tail.cutShort();
  expect([tail.inTail(5.69, 5), tail.inTail(5.71, 5)]).toEqual([true, false]);
});

it('hears the first note after a count, a little early or on a slow speaker, and not the last word', () => {
  // The word ends 1 s from now and the beat is at 1.2 s, both as sent.
  tail.diesOut(1, 1.2);
  expect([tail.inTail(6.1, 5), tail.inTail(6.14, 5)]).toEqual([true, false]);
  tail.diesOut(1, 1.2, 0.3);
  expect([tail.inTail(6.39, 5), tail.inTail(6.44, 5)]).toEqual([true, false]);
});
