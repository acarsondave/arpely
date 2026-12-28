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
