import { expect, it } from 'vitest';
import { delayFrom, toTheEar } from './headphoneDelay';

/** D-DU-UDU at 90: eighths a third of a second apart. */
const STEP = 1 / 3;
const oldFaithful = (slot: number) => 'D-DU-UDU'[((slot % 8) + 8) % 8] !== '-';
/** Four bars of strums that reach the mic `delay` after their clicks, `wander` seconds early and late in turn, the ups `up` later still. */
const played = (delay: number, { wander = 0.012, up = 0, slots = 0, step = STEP } = {}) =>
  Array.from({ length: 32 }, (_, k) => k).filter(oldFaithful).map((k, i) => (k + slots) * step + delay + (i % 2 ? wander : -wander) + (k % 2 ? up : 0));

it.each([0.15, 0.2, 0.26])('finds a delay of %f s the browser left out', (delay) => {
  expect(delayFrom(played(delay), STEP, oldFaithful, 0.02)).toBeCloseTo(delay, 1);
  expect(Math.abs((delayFrom(played(delay), STEP, oldFaithful, null) ?? 0) - delay)).toBeLessThan(0.015);
});

it('leaves lateness that may be the player’s own to be scored', () => {
  expect(delayFrom(played(0.02 + 0.08), STEP, oldFaithful, 0.02)).toBeNull();
  expect(delayFrom(played(0.2), STEP, oldFaithful, 0.2)).toBeNull();
});

it('says nothing for strums that wander, too few of them, or late ups alone', () => {
  expect(delayFrom(played(0.2, { wander: 0.07 }), STEP, oldFaithful, 0.02)).toBeNull();
  expect(delayFrom(played(0.2).slice(0, 11), STEP, oldFaithful, 0.02)).toBeNull();
  expect(delayFrom(played(0.02, { up: 0.12 }), STEP, oldFaithful, 0.02)).toBeNull();
});

it('does not take the pattern played a count late for a delay', () => {
  for (const said of [0.02, null]) expect(delayFrom(played(0.02, { slots: 1 }), STEP, oldFaithful, said)).toBeNull();
});

it('times the lights by the way out alone when the mic is wireless too', () => {
  expect([toTheEar(0.2, 0.02, false), toTheEar(0.35, 0.2, true), toTheEar(0.4, null, true), toTheEar(0.4, 0.015, true)]).toEqual([0.2, 0.2, 0.2, 0.2]);
});

it.each([-0.045, -0.06, -0.08])('scores a player steadily %f s ahead as ahead, where every slot is played', (ahead) => {
  for (const [step, said] of [[1 / 3, 0.015], [0.4, 0.015], [0.25, 0.015]] as const) {
    const strums = Array.from({ length: 30 }, (_, k) => k * step + 0.03 + ahead + (k % 2 ? 0.01 : -0.01));
    expect(delayFrom(strums, step, () => true, said)).toBeNull();
    // With no figure from the browser only steadiness is judged, but the lights don't move a slot.
    expect(delayFrom(strums, step, () => true, null) ?? 0).toBeLessThan(0.05);
  }
});

/** Takes of 80 strums with a hand's wobble (18 ms, bell-shaped), asked about strum by strum as the drill does: how many end up with a delay. */
function fooled(takes: number, step: number, off: number, plays: (slot: number) => boolean) {
  let seed = 11;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const wobble = () => 0.018 * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  return Array.from({ length: takes }, () => Array.from({ length: 80 }, (_, k) => k).filter(plays).map((k) => k * step + off + wobble()))
    .filter((take) => take.some((_, i) => delayFrom(take.slice(0, i + 1), step, plays, 0.015) !== null)).length;
}

it('is not worn down by a real hand steadily early or late, and still finds a real delay', () => {
  const every = () => true;
  for (const [step, off] of [[1 / 3, -0.06], [1 / 3, -0.08], [3 / 11, 0.06]] as const) expect(fooled(30, step, 0.03 + off, every)).toBe(0);
  expect(fooled(30, STEP, 0.21, oldFaithful)).toBe(30);
});

it('takes an even eighth of a second behind the browser’s figure for a delay, not less', () => {
  expect(delayFrom(played(0.13, { wander: 0 }), STEP, oldFaithful, 0.02)).toBeNull();
  expect(delayFrom(played(0.15, { wander: 0 }), STEP, oldFaithful, 0.02)).not.toBeNull();
});
