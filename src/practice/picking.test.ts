import { describe, expect, it } from 'vitest';
import { angledFrom, halfAt, halvesOf } from './picking';

const BEAT = 1;
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('alternate picking', () => {
  it('turns the pick at the first click of the second half', () => {
    expect(angledFrom(60, 60)).toBe(30);
    // 45 bpm for 30 s: half way is click 11.25, so click 11 is still flat.
    expect(angledFrom(30, 45)).toBe(12);
    expect([halfAt(-1, 30), halfAt(29, 30), halfAt(30, 30)]).toEqual(['Flat', 'Flat', 'Angled']);
  });

  it('scores each half on its own picks', () => {
    const clicks = upTo(60);
    const hits = clicks.map((k) => (k >= 30 && k % 2 ? 90 : 5));
    const { Flat, Angled } = halvesOf(hits, clicks, 30, 59, BEAT);
    expect(Flat).toBe(100);
    expect(Angled).toBeLessThan(60);
  });

  it('gives a half nobody has reached no number', () => {
    const clicks = upTo(20);
    expect(halvesOf(clicks.map(() => 0), clicks, 30, 19, BEAT)).toEqual({ Flat: 100, Angled: null });
  });

  it('counts a pick 40 ms off as in time, and one 60 ms off as not', () => {
    const clicks = upTo(30);
    expect(halvesOf(clicks.map(() => 40), clicks, 30, 29, BEAT).Flat).toBe(100);
    expect(halvesOf(clicks.map(() => 60), clicks, 30, 29, BEAT).Flat).toBe(0);
  });
});
