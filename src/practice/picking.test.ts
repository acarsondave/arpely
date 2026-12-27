import { describe, expect, it } from 'vitest';
import { inTimePercent, PICK_IN_TIME_MS, tallyStrum, type TimingTally } from '../audio/groove';
import { angledFrom, halfAt, halvesOf } from './picking';

const BEAT = 1;
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
const take = (hits: number[]) => ({ hits, clicks: upTo(hits.length), offsets: hits });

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
    const { Flat, Angled } = halvesOf(take(hits), 30, 59, BEAT);
    expect(Flat).toBe(100);
    expect(Angled).toBeLessThan(60);
  });

  it('gives a half nobody has reached no number', () => {
    const clicks = upTo(20);
    expect(halvesOf(take(clicks.map(() => 0)), 30, 19, BEAT)).toEqual({ Flat: 100, Angled: null });
  });

  it('counts a pick 40 ms off as in time, and one 60 ms off as not', () => {
    const clicks = upTo(30);
    expect(halvesOf(take(clicks.map(() => 40)), 30, 29, BEAT).Flat).toBe(100);
    expect(halvesOf(take(clicks.map(() => 60)), 30, 29, BEAT).Flat).toBe(0);
  });

  it('agrees with the whole take when it is mostly luck', () => {
    // A riff over the click: three notes a beat, spread evenly round it, the nearest kept.
    const tally: TimingTally = { hits: new Map(), offsets: [] };
    for (let i = 0; i < 180; i++) tallyStrum(tally, i / 3 + ((i * 7) % 11) / 33, 0, BEAT);
    const clicks = [...tally.hits.keys()].sort((a, b) => a - b).filter((k) => k < 60);
    const view = { clicks, hits: clicks.map((k) => tally.hits.get(k) as number), offsets: tally.offsets };
    const whole = inTimePercent(tally, 59, BEAT, PICK_IN_TIME_MS) as number;
    const { Flat, Angled } = halvesOf(view, 30, 59, BEAT) as Record<'Flat' | 'Angled', number>;
    expect(Math.abs((Flat + Angled) / 2 - whole)).toBeLessThanOrEqual(2);
  });

  it.each([[18, 50], [24, 36], [30, 50], [40, 45]])('agrees with the whole take after a stop from click %i to %i', (from, to) => {
    const clicks = upTo(60).filter((k) => k < from || k >= to);
    const hits = clicks.map((k) => (k % 10 ? 5 : 90));
    const whole = inTimePercent({ hits: new Map(clicks.map((k, i) => [k, hits[i] as number])), offsets: hits }, 59, BEAT, PICK_IN_TIME_MS) as number;
    const { Flat, Angled } = halvesOf({ clicks, hits, offsets: hits }, 30, 59, BEAT) as Record<'Flat' | 'Angled', number>;
    expect(whole).toBeGreaterThanOrEqual(Math.min(Flat, Angled));
    expect(whole).toBeLessThanOrEqual(Math.max(Flat, Angled));
  });

  it('starts counting at the first pick, so a late start costs nothing', () => {
    const clicks = upTo(60).filter((k) => k >= 40);
    expect(halvesOf({ clicks, hits: clicks.map(() => 0), offsets: clicks.map(() => 0) }, 30, 59, BEAT)).toEqual({ Flat: null, Angled: 100 });
  });
});
