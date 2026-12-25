import { describe, expect, it } from 'vitest';
import { stringName } from './finderQuiz';
import { CLEAN_TO_RAISE, LEVELS, asStanding, fingering, makePhrase, offBy, step, worseOff } from './playbackQuiz';

describe('phrases and levels', () => {
  it('makes phrases of the level’s length, in key, with no note repeated back to back', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const level of LEVELS) {
      for (let i = 0; i < 50; i++) {
        const p = makePhrase(level, rand);
        expect(p).toHaveLength(level.notes);
        p.forEach((m, j) => {
          expect(level.pcs).toContain(m % 12);
          if (j) expect(Math.abs(m - (p[j - 1] as number))).toBeGreaterThan(0);
          if (j) expect(Math.abs(m - (p[j - 1] as number))).toBeLessThanOrEqual(level.maxStep);
        });
        expect(fingering(p).every((x) => x.f >= 0 && x.f <= 5)).toBe(true);
      }
    }
  });

  it('raises after three clean in a row and eases off after two misses', () => {
    let s = { at: 1, pips: 0 };
    let misses = 0;
    for (let i = 0; i < CLEAN_TO_RAISE; i++) ({ standing: s, misses } = step(s, misses, true));
    expect(s).toEqual({ at: 2, pips: 0 });
    ({ standing: s, misses } = step(s, misses, false));
    expect(s).toEqual({ at: 2, pips: 0 });
    const eased = step(s, misses, false);
    expect(eased).toEqual({ standing: { at: 1, pips: 0 }, misses: 0, moved: 'down' });
  });

  it('reads a stored standing back, or starts at the bottom', () => {
    expect(asStanding({ at: 3, pips: 2 })).toEqual({ at: 3, pips: 2 });
    expect(asStanding({ at: 99, pips: 0 })).toEqual({ at: 0, pips: 0 });
    expect(asStanding(null)).toEqual({ at: 0, pips: 0 });
  });
});

describe('the tuning tip', () => {
  const phrase = [55, 57, 59]; // G A B, all on the G string

  it('keeps the furthest-off note past 20 cents, and nothing inside it', () => {
    expect(worseOff(undefined, phrase, 0, 55, -12)).toBeUndefined();
    const g = worseOff(undefined, phrase, 0, 55, -25);
    expect(g).toEqual({ i: 0, cents: -25 });
    expect(worseOff(g, phrase, 1, 57, 22)).toBe(g);
    expect(worseOff(g, phrase, 2, 59, 31)).toEqual({ i: 2, cents: 31 });
  });

  it('skips a note credited in another octave, and names the string the phrase fingers', () => {
    expect(worseOff(undefined, phrase, 1, 69, -35)).toBeUndefined();
    expect(offBy(phrase, { i: 1, cents: -25 })).toEqual({ string: stringName((fingering(phrase)[1] as { s: number }).s), cents: 25, way: 'flat' });
    expect(() => offBy(phrase, { i: 5, cents: 30 })).toThrow();
  });
});
