import { expect, it } from 'vitest';
import { restartPass, startFollow } from './follow';
import { hearAt, sweep } from './playhead';

// E4, F4, G4 on the high string at slots 0, 1 and 3 of a four-slot riff.
const riff = { notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 1, t: 1 }, { s: 0, f: 3, t: 3 }] };
const laps = { from: 0, span: [0, 4], slotSec: 0.6, grain: 1 } as const;
const start = () => startFollow(riff);
const play = (...notes: [midi: number, slots: number][]) => notes.reduce((f, [midi, slots]) => hearAt(f, midi, slots, laps).follow, start());

it('gives a note to the first step that was not over when it was played', () => {
  expect(play([64, 0.7]).marks).toEqual({ 0: 'heard' });
  // Too late for the first step, in time for the second.
  expect(play([65, 0.8]).marks).toEqual({ 0: 'missed', 1: 'heard' });
});

it('gives a step its own pitch up to a slot late, until the clock gives it up', () => {
  expect(play([64, 1]).marks).toEqual({ 0: 'heard' });
  expect(play([64, 1.1]).marks).toEqual({ 0: 'missed', 1: 'wrong' });
  expect(hearAt(sweep(start(), 0.8, laps), 64, 0.8, laps).follow.marks).toEqual({ 0: 'missed', 1: 'wrong' });
});

it('gives a late note to its own step when the next one repeats the pitch', () => {
  const twice = startFollow({ notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 0, t: 1 }] });
  const first = hearAt(twice, 64, 0.8, laps).follow;
  expect(first.marks).toEqual({ 0: 'heard' });
  expect(hearAt(first, 64, 1.8, laps).follow.prev).toEqual({ 0: 'heard', 1: 'heard' });
});

it('gives a repeated pitch to the next step from 0.11 s ahead of it, and never from more than half a slot', () => {
  const twice = startFollow({ notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 0, t: 1 }] });
  const at = (sec: number, slotSec: number) => hearAt(twice, 64, 1 - sec / slotSec, { ...laps, slotSec });
  // The first one was skipped: the second, a little ahead of the click, doesn't stand in for it.
  expect(at(0.1, 0.6).follow.prev).toEqual({ 0: 'missed', 1: 'heard' });
  expect(at(0.1, 0.6).late).toBeCloseTo(-1 / 6);
  expect(at(0.1, 0.25).follow.prev).toEqual({ 0: 'missed', 1: 'heard' });
  expect(at(0.12, 0.6).follow.marks).toEqual({ 0: 'heard' });
  expect(at(0.09, 0.15).follow.marks).toEqual({ 0: 'heard' });
  expect(at(0.07, 0.15).follow.prev).toEqual({ 0: 'missed', 1: 'heard' });
  // With a rest between them, the end of the first one's slot is still far from the second.
  const apart = startFollow({ notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 0, t: 2 }] });
  expect(hearAt(apart, 64, 0.9, laps).follow.marks).toEqual({ 0: 'heard' });
});

it('gives the next step its own pitch from half a slot early', () => {
  // The first step slipped or went unplayed: the note ahead is not a second slip on it.
  expect(play([66, 0], [65, 0.5]).marks).toEqual({ 0: 'wrong', 1: 'heard' });
  expect(play([65, 0.5]).marks).toEqual({ 0: 'missed', 1: 'heard' });
  expect(play([65, 0.4]).marks).toEqual({ 0: 'wrong' });
});

it('says how far past its step a right note was, negative when early', () => {
  expect(hearAt(start(), 64, 0.1, laps).late).toBeCloseTo(0.1);
  expect(hearAt(start(), 65, 0.5, laps).late).toBeCloseTo(-0.5);
  expect(hearAt(start(), 66, 0.1, laps).late).toBeUndefined();
  // Just before the loop comes round: early for the next lap's first step, not a lap late.
  expect(hearAt(play([64, 0], [65, 1], [67, 3]), 64, 3.8, laps).late).toBeCloseTo(-0.2);
});

it('marks a pitch nobody asked for only from a quarter slot before the step', () => {
  // The first note heard twice, or its overtone, is not a slip on the second step.
  expect(play([64, 0], [64, 0.6]).marks).toEqual({ 0: 'heard' });
  expect(play([64, 0], [76, 0.7]).marks).toEqual({ 0: 'heard' });
  expect(play([64, 0], [66, 0.8]).marks).toEqual({ 0: 'heard', 1: 'wrong' });
  // The right pitch counts however early it comes.
  expect(play([64, 0], [65, 0.3]).marks).toEqual({ 0: 'heard', 1: 'heard' });
});

it('counts on over the laps, and from the pass the clock started on', () => {
  const second = play([64, 0], [65, 1], [67, 3]);
  expect(second.passes).toBe(1);
  // The last note ringing on at the end of the lap, then a slip on the next lap's first step.
  expect(hearAt(second, 67, 3.5, laps).follow.marks).toEqual({});
  expect(hearAt(second, 67, 4, laps).follow.marks).toEqual({ 0: 'wrong' });
  expect(sweep(second, 4.7, laps).marks).toEqual({});
  expect(sweep(second, 4.8, laps).marks).toEqual({ 0: 'missed' });
  expect(sweep(second, 0.8, { ...laps, from: 1 }).marks).toEqual({ 0: 'missed' });
});

it('places the steps of a looped bar from the start of the loop', () => {
  const loop = { ...laps, span: [1, 4] } as const;
  const f = startFollow(riff, 60, loop.span);
  expect(sweep(f, 0.7, loop).at).toBe(0);
  expect(sweep(f, 0.8, loop).at).toBe(1);
  // The loop's last note ends the pass.
  expect(hearAt(f, 67, 2, loop).follow.prev).toEqual({ 1: 'missed', 2: 'heard' });
  // A tab that slept wakes many laps on: one call catches up. Slots 1000 are 333 laps of three and one slot.
  expect(sweep(f, 1000, loop).passes).toBe(333);
});

it('starts a pass over with nothing marked', () => {
  const slip = hearAt(startFollow({ notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 1, t: 1 }] }), 66, 0, laps).follow;
  expect(slip.marks).toEqual({ 0: 'wrong' });
  const { at, marks } = restartPass(slip);
  expect({ at, marks }).toEqual({ at: 0, marks: {} });
});

it('takes a pitch played on a chord nobody checks for part of it, not for a slip on the note beside it', () => {
  // A note, a two-note chord, a note: slots 0, 1 and 2 of three.
  const f = startFollow({ notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 3, t: 1 }, { s: 1, f: 3, t: 1 }, { s: 0, f: 1, t: 2 }] });
  const after = hearAt(f, 64, 0, laps).follow;
  expect(hearAt(after, 67, 1.1, laps).follow.marks).toEqual({ 0: 'heard' });
  expect(hearAt(after, 67, 1.9, laps).follow.marks).toEqual({ 0: 'heard', 3: 'wrong' });
  expect(hearAt(after, 65, 2, laps).follow.passes).toBe(1);
});

it('never gives a string of an unscored chord to a later note of the same pitch', () => {
  // A chord with an E4 in it on slot 0, the same E4 alone on slot 3.
  const mixed = startFollow({ notes: [{ s: 0, f: 0, t: 0 }, { s: 1, f: 0, t: 0 }, { s: 0, f: 0, t: 3 }] });
  const strummed = hearAt(mixed, 64, 0.1, laps);
  expect(strummed.late).toBeUndefined();
  expect(strummed.follow.marks).toEqual({});
  // The note itself still counts, a little early or late.
  expect(hearAt(strummed.follow, 64, 2.6, laps).follow.prev).toEqual({ 2: 'heard' });
  expect(hearAt(strummed.follow, 64, 3.4, laps).follow.prev).toEqual({ 2: 'heard' });
});
