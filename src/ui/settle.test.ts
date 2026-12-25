import { describe, expect, it } from 'vitest';
import { settle } from './settle';

// --ease-out is cubic-bezier(0.23, 1, …): it leaves at 1/0.23 of its average pace.
const STEEP = 1 / 0.23;

describe('sheet settle after a release', () => {
  it('leaves at the finger speed when that fits the allowed durations', () => {
    const { ms, lift } = settle(8, 340, STEEP, 140, 250);
    expect(ms).toBeLessThan(250);
    expect((lift * 340) / ms).toBeCloseTo(8);
  });

  it('a fast flick and a held release settle differently', () => {
    const flick = settle(3, 340, STEEP, 140, 250);
    const held = settle(0, 340, STEEP, 140, 250);
    expect(held).toEqual({ ms: 250, lift: 1 });
    expect(flick.ms).toBe(250);
    expect(flick.lift).toBeCloseTo((3 * 250) / 340);
  });

  it('never starts slower than its average pace, faster than the token, or outside the durations', () => {
    expect(settle(-2, 100, STEEP, 140, 250)).toEqual({ ms: 250, lift: 1 });
    expect(settle(100, 100, STEEP, 140, 250)).toEqual({ ms: 140, lift: STEEP });
    expect(settle(5, 0, STEEP, 140, 250)).toEqual({ ms: 140, lift: STEEP });
  });
});
