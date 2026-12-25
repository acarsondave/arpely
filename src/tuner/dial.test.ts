import { describe, expect, it, vi } from 'vitest';
import { Dial, glide } from './dial';

/** Where the needle is after `ms`, drawn at `fps`. */
const after = (from: number, to: number, ms: number, fps: number) => {
  const gap = 1000 / fps;
  let at = from;
  for (let t = gap; t <= ms + 1e-6; t += gap) at = glide(at, to, gap, 150);
  return at;
};

describe('the needle', () => {
  it('covers nearly all of the way in the settle time, then stops exactly there', () => {
    expect(after(-40, 0, 150, 60)).toBeGreaterThan(-1);
    expect(after(-40, 0, 400, 60)).toBe(0);
  });

  it('is in the same place at 30, 60 and 120 frames a second', () => {
    for (const fps of [30, 120]) expect(after(-40, 10, 100, fps)).toBeCloseTo(after(-40, 10, 100, 60), 6);
  });

  it('trails a turning peg by under 50 ms and never runs past it', () => {
    let at = 0;
    for (let t = 1000 / 60; t < 1000; t += 1000 / 60) {
      const peg = 0.06 * t; // 60 cents a second
      at = glide(at, peg, 1000 / 60, 150);
      expect(at).toBeLessThanOrEqual(peg);
      if (t > 300) expect(peg - at).toBeLessThan(0.06 * 50);
    }
  });

  it('does not move backwards when a frame arrives out of order', () => {
    expect(glide(10, 20, -5, 150)).toBe(10);
  });
});

describe('the dial', () => {
  it('tells its listeners about every new reading and nothing else, until they leave', () => {
    const dial = new Dial();
    const heard = vi.fn();
    const leave = dial.subscribe(heard);
    dial.set(4.6);
    dial.set(4.6);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(dial.cents()).toBe(5);
    leave();
    dial.set(-3);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
