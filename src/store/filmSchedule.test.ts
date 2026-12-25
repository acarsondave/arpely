import { describe, expect, it } from 'vitest';
import { asksToFilm, cleanSchedule, DEFAULT_SCHEDULE } from './filmSchedule';

// 17 Dec 2026 is a Thursday (index 3, Monday first).
const thu = new Date(2026, 11, 17, 19, 30);
const thursdays = { mode: 'weekly' as const, days: [false, false, false, true, false, false, false] };

describe('asksToFilm', () => {
  it('asks on a ticked day and not on the others', () => {
    expect(asksToFilm(true, thursdays, '', thu)).toBe(true);
    expect(asksToFilm(true, thursdays, '', new Date(2026, 11, 18, 9))).toBe(false);
  });

  it('never asks on Manual or with filming off', () => {
    expect(asksToFilm(true, { ...thursdays, mode: 'manual' }, '', thu)).toBe(false);
    expect(asksToFilm(false, { ...thursdays, mode: 'every' }, '', thu)).toBe(false);
  });

  it('asks every day on Every session, until Not today is answered', () => {
    const every = { ...DEFAULT_SCHEDULE, mode: 'every' as const };
    expect(asksToFilm(true, every, '', new Date(2026, 11, 15))).toBe(true);
    expect(asksToFilm(true, every, '2026-12-17', thu)).toBe(false);
    expect(asksToFilm(true, every, '2026-12-16', thu)).toBe(true);
  });
});

describe('cleanSchedule', () => {
  it('keeps a good schedule and repairs a broken one', () => {
    expect(cleanSchedule(thursdays)).toEqual(thursdays);
    expect(cleanSchedule({ mode: 'often', days: [true] } as never)).toEqual(DEFAULT_SCHEDULE);
  });
});
