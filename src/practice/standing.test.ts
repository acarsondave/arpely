import { describe, expect, it } from 'vitest';
import { grow, standingAfter, standingOf } from './standing';

describe('pattern standing', () => {
  it('is new until a day counts, then learning whatever the score', () => {
    expect(standingOf([])).toBe(0);
    expect(standingOf([40])).toBe(1);
    expect(standingOf([95])).toBe(1);
  });

  it('moves up only on days at or past the bar and stops at automatic', () => {
    expect(standingOf([70, 84, 60])).toBe(1);
    expect(standingOf([70, 85])).toBe(2);
    expect(standingOf([70, 90, 92, 99, 100])).toBe(3);
    expect(grow(3, 10)).toBe(3);
  });
});

describe('standing on the result', () => {
  it('counts today once, at its best take, and pops only when this take moved it', () => {
    expect(standingAfter(1, 90, undefined)).toEqual({ after: 2, grew: true });
    // An earlier 90 today already moved it; a weaker retry keeps it there without a pop.
    expect(standingAfter(1, 70, 90)).toEqual({ after: 2, grew: false });
    expect(standingAfter(1, undefined, 90)).toEqual({ after: 2, grew: false });
    expect(standingAfter(1, 90, 70)).toEqual({ after: 2, grew: true });
  });

  it('leaves it where it was when nothing today counted', () => {
    expect(standingAfter(2, undefined, undefined)).toEqual({ after: 2, grew: false });
    expect(standingAfter(0, undefined, undefined)).toEqual({ after: 0, grew: false });
  });
});

describe('standing across Again', () => {
  it('a weaker retry after a counted 90 keeps the stroke and does not pop again', () => {
    // First take: nothing today yet.
    expect(standingAfter(1, 90, undefined)).toEqual({ after: 2, grew: true });
    // Again re-reads today's best, which now holds the 90.
    expect(standingAfter(1, 70, 90)).toEqual({ after: 2, grew: false });
    expect(standingAfter(1, 90, 90)).toEqual({ after: 2, grew: false });
  });
});
