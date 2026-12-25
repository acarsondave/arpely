import { expect, it } from 'vitest';
import { stepSlots } from './step';

it.each([
  [8, 271, 30, 4], // a 390 px phone held upright
  [16, 212, 30, 4], // 320 px, sixteenths
  [6, 271, 30, 6],
  [8, 594, 30, 8], // on its side: the whole bar
  [8, 40, 30, 1],
])('a bar of %i slots with %i px of room, %i px a slot, steps %i at a time', (bar, room, px, step) => {
  expect(stepSlots(bar, room, px)).toBe(step);
});
