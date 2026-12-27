import { describe, expect, it } from 'vitest';
import type { DayLog, Mark } from '../store/model';
import { mergeDay } from './mergeDay';

const day = (marks: Record<string, Mark>, note?: string): DayLog => ({ date: '2026-12-01', marks, ...(note && { note }) });
const scored: Mark = { at: 1, score: { text: '30/min', fill: 0.5, value: 30, unit: '/min' } };
const other: Mark = { at: 2 };

/** Merged as each of the two devices would, which must agree unless both rewrote the note. */
function both(a: DayLog | undefined, b: DayLog | undefined, base?: DayLog) {
  const one = mergeDay(a, b, base);
  expect(mergeDay(b, a, base)).toEqual(one);
  return one;
}

it('leaves a score cleared when the task was run again without one', () => {
  expect(both(day({ s: { at: 3 } }), day({ s: scored, u: other }), day({ s: scored }))).toEqual(day({ s: { at: 3 }, u: other }));
});

it.each([2, 4])('takes the score one device changed over the old one the other carried along (at %i)', (at) => {
  const carried = day({ s: { ...scored, at } });
  const latest = Math.max(3, at);
  const better: Mark = { at: 3, score: { text: '40/min', fill: 0.7, value: 40, unit: '/min' } };
  expect(both(day({ s: { at: 3 } }), carried, day({ s: scored }))).toEqual(day({ s: { at: latest } }));
  expect(both(day({ s: better }), carried, day({ s: scored }))).toEqual(day({ s: { ...better, at: latest } }));
});

it('keeps a task played again on one device over a clear on the other', () => {
  const again = { ...scored, at: 3 };
  expect(both(day({ s: again }), undefined, day({ s: scored }))).toEqual(day({ s: again }));
});

it('leaves a cleared note cleared, and takes the one that was rewritten', () => {
  const base = day({ s: scored }, 'buzzy F');
  const elsewhere = day({ s: scored, u: other }, 'buzzy F');
  expect(both(day({ s: scored }), elsewhere, base)).toEqual(day({ s: scored, u: other }));
  expect(both(day({ s: scored }, 'clean F'), elsewhere, base)).toEqual(day({ s: scored, u: other }, 'clean F'));
});

it('is no day at all once both sides are cleared', () => {
  expect(both(day({ u: other }), day({ s: scored }), day({ s: scored, u: other }))).toBeUndefined();
});

it('keeps everything when there is no base to tell a clear by', () => {
  expect(both(day({ s: scored }), day({ u: other }, 'buzzy F'))).toEqual(day({ s: scored, u: other }, 'buzzy F'));
});

describe('an old score added on one device', () => {
  const ticked: Mark = { at: 1, seconds: 60 };
  const added: Mark = { ...ticked, score: { text: '41%', fill: 1, value: 41, unit: '%' } };

  it('stays off a tick cleared on the other', () => {
    expect(both(day({ s: added, u: other }), day({ u: other }), day({ s: ticked, u: other }))).toEqual(day({ u: other }));
    expect(both(day({ s: added }), undefined, day({ s: ticked }))).toBeUndefined();
  });

  it('stays off a run made on the other, scored or not', () => {
    const again: Mark = { at: 3, seconds: 60 };
    const lower: Mark = { ...again, score: { text: '30%', fill: 0.7, value: 30, unit: '%' } };
    expect(both(day({ s: added }), day({ s: again }), day({ s: ticked }))).toEqual(day({ s: again }));
    expect(both(day({ s: added }), day({ s: lower }), day({ s: ticked }))).toEqual(day({ s: lower }));
  });

  it('is kept when the other changed something else that day', () => {
    expect(both(day({ s: added }), day({ s: ticked, u: other }), day({ s: ticked }))).toEqual(day({ s: added, u: other }));
  });
});
