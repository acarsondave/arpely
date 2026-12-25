import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { msUntilNextLocalMidnight } from './day';

const HOUR = 3_600_000;
// A zone with DST, so the 23 and 25 hour days exist.
beforeAll(() => {
  vi.stubEnv('TZ', 'Europe/Berlin');
});
afterAll(() => {
  vi.unstubAllEnvs();
});

describe('msUntilNextLocalMidnight', () => {
  it('is a whole day from midnight on a normal day', () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 8))).toBe(24 * HOUR);
  });

  it('is 23 hours on the spring-forward day', () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 2, 29))).toBe(23 * HOUR);
  });

  it('is 25 hours on the fall-back day', () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 9, 25))).toBe(25 * HOUR);
  });

  it('counts down from the current time', () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 8, 23, 59, 30))).toBe(30_000);
  });
});
