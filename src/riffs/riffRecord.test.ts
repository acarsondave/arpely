import { expect, it } from 'vitest';
import { startFollow, type Follow } from './follow';
import { hearAt } from './playhead';
import { judged } from './riffRecord';

// E4, F4, G4 on the high string at slots 0, 1 and 3 of a four-slot riff.
const riff = { notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 1, t: 1 }, { s: 0, f: 3, t: 3 }] };
const laps = { from: 0, span: [0, 4], slotSec: 0.5, grain: 1 } as const;
const after = (...notes: [midi: number, slots: number][]): Follow => notes.reduce((f, [midi, slots]) => hearAt(f, midi, slots, laps).follow, startFollow(riff));

it('says which step a note was credited to and how late it was', () => {
  expect(judged(after(), 64, 0.2, laps)).toEqual({ kind: 'note', midi: 64, call: 'right', pos: 0.2, slot: 0, offMs: 100 });
  // The second time round, a little early.
  expect(judged(after([64, 0], [65, 1], [67, 3]), 64, 3.9, laps)).toEqual({ kind: 'note', midi: 64, call: 'right', pos: 3.9, slot: 0, offMs: -50 });
});

it('shows a right note that came too late as late, not as another pitch', () => {
  expect(judged(after(), 65, 2.5, laps)).toMatchObject({ call: 'ignored', slot: 1, offMs: 750 });
});

it('says wrong for a pitch the riff doesn’t have, with no step to name', () => {
  expect(judged(after(), 70, 0, laps)).toEqual({ kind: 'note', midi: 70, call: 'wrong', pos: 0 });
});

it('keeps what was played before the first beat, and what no clock could place', () => {
  expect(judged(after(), 64, -2, laps)).toEqual({ kind: 'note', midi: 64, call: 'count-in', pos: -2 });
  expect(judged(after(), 64, NaN, laps)).toEqual({ kind: 'note', midi: 64, call: 'unplaced' });
});
