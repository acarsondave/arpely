import { describe, expect, it } from 'vitest';
import { RUST_MS } from '../practice/tempo';
import { RAMP } from './follow';
import { beatOf, startSpeed } from './startSpeed';

const NOW = Date.UTC(2026, 11, 20, 12);
const DAY = 24 * 60 * 60 * 1000;

describe('startSpeed', () => {
  it('opens a riff never played at its speed, unmarked', () => {
    expect(startSpeed({ speed: 60 }, NOW)).toEqual({ speed: 60, auto: false });
  });

  it('keeps the reached speed after a clean, recent session', () => {
    expect(startSpeed({ speed: 80, clean: 0.9, playedAt: NOW - DAY }, NOW)).toEqual({ speed: 80, auto: false });
  });

  it('eases off one step after a shaky last session', () => {
    expect(startSpeed({ speed: 80, clean: 0.6, playedAt: NOW - DAY }, NOW)).toEqual({ speed: 80 - RAMP.step, auto: true });
  });

  it('eases off one step after a long gap, however clean', () => {
    expect(startSpeed({ speed: 80, clean: 1, playedAt: NOW - RUST_MS - DAY }, NOW)).toEqual({ speed: 80 - RAMP.step, auto: true });
  });

  it('never goes under the ramp start, and marks nothing when it can not ease', () => {
    expect(startSpeed({ speed: RAMP.start, clean: 0.2, playedAt: NOW - DAY }, NOW)).toEqual({ speed: RAMP.start, auto: false });
  });
});

describe('beatOf', () => {
  it('lights the first dot on each bar line and counts clicks of two slots', () => {
    expect([0, 1.75, 2, 7.5, 8, 14].map((p) => beatOf(p, { bar: 8, beat: 2 }, 4))).toEqual([0, 0, 1, 3, 0, 3]);
  });

  it('moves only on a click on odd bars, so a bar line between clicks lights nothing new', () => {
    // Seven-slot bars: clicks at 0 2 4 6 | 8 10 12 | 14; slot 7 is a bar line with no click.
    expect([0, 6, 7, 8, 13.5, 14].map((p) => beatOf(p, { bar: 7, beat: 2 }, 4))).toEqual([0, 3, 3, 0, 2, 0]);
    // Looping bar 2: the clicks start on its bar line (slot 7).
    expect([7, 9, 12, 13].map((p) => beatOf(p, { bar: 7, beat: 2 }, 4, 7))).toEqual([0, 1, 2, 3]);
  });

  it('counts the count-in from its accented first click, holding the last dot on short bars', () => {
    expect([-8, -6, -4, -2].map((p) => beatOf(p, { bar: 8, beat: 2 }, 4))).toEqual([0, 1, 2, 3]);
    expect([-8, -6, -4, -2].map((p) => beatOf(p, { bar: 6, beat: 2 }, 4))).toEqual([0, 1, 2, 2]);
  });
});
