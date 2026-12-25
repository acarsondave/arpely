import { expect, it } from 'vitest';
import type { UserRiff } from '../store/db';
import { mergeRecord } from '../account/mergeRecord';
import { beatIn, beatsPerMinute, countRow, grainOf } from './count';
import { midi, toAscii } from './model';
import { startFollow, unscored } from './follow';
import { hearAt, sweep, type Laps } from './playhead';
import { parseTab } from './parse';
import { STARTER_RIFFS, withStored } from './starters';

const starter = (id: string) => STARTER_RIFFS.find((r) => r.id === `starter-${id}`) as UserRiff;
const counts = (r: Pick<UserRiff, 'bar' | 'beat' | 'notes' | 'slots'>) => {
  const row = countRow(r);
  return [...new Set(r.notes.map((n) => n.t))].map((t) => row[t]?.text).join(' ');
};

it.each(STARTER_RIFFS.map((r) => [r.name, r] as const))('%s is finished by playing it right, twice over for a faster tempo', (_, riff) => {
  const laps: Laps = { from: 0, span: [0, riff.slots], slotSec: 6000 / (riff.bpm * riff.speed), grain: grainOf(riff) };
  const free = unscored(riff);
  let f = startFollow(riff, riff.speed);
  for (const lap of [0, 1]) {
    for (const n of riff.notes) {
      const at = lap * riff.slots + n.t;
      f = sweep(f, at, laps);
      // The mic names one note of a chord, whichever it likes.
      f = hearAt(f, midi(n), at, laps).follow;
      if (free.has(n.t)) expect(f.marks[riff.notes.indexOf(n)]).toBeUndefined();
    }
  }
  expect([f.passes, f.speed]).toEqual([2, riff.speed + 5]);
  expect(Object.values(f.prev).every((m) => m === 'heard')).toBe(true);
});

it.each(STARTER_RIFFS.map((r) => [r.name, r] as const))('%s has a count under every note, and the same notes after a trip through the tab text', (_, riff) => {
  const row = countRow(riff);
  expect(riff.notes.filter((n) => !row[n.t]?.text)).toEqual([]);
  expect(riff.notes.every((n) => n.t < riff.slots)).toBe(true);
  const back = parseTab(toAscii(riff).join('\n'), riff.name, riff.bar);
  expect(back.ok && [back.riff.bar, back.riff.slots, back.riff.notes]).toEqual([riff.bar, riff.slots, riff.notes]);
});

it('counts eighths, sixteenths, triplets and three notes over two beats', () => {
  expect(counts(starter('sunshine-of-your-love'))).toBe('1 + 2 + + + + + 3 4');
  expect(counts({ bar: 16, slots: 16, notes: [0, 1, 2, 3, 4].map((t) => ({ s: 0, f: 0, t })) })).toBe('1 e + a 2');
  expect(counts({ bar: 12, slots: 12, notes: [0, 1, 2, 3].map((t) => ({ s: 0, f: 0, t })) })).toBe('1 trip let 2');
  expect(counts({ bar: 6, slots: 6, notes: [0, 1, 2, 5].map((t) => ({ s: 0, f: 0, t })) })).toBe('1 + 2 +');
  expect(counts(starter('seven-nation-army'))).toBe('1 + 3 trip let 1 3 1 + 3 trip let 1 trip let 3');
});

it('keeps the tempo and beat of riffs saved before the beat was', () => {
  const old = { bar: 8, bpm: 160 };
  expect([beatIn(old), beatsPerMinute(old)]).toEqual([2, 80]);
  expect(STARTER_RIFFS.map(beatsPerMinute)).toEqual([120, 123, 115, 120, 96, 150, 123, 150, 61]);
});

it('lays progress over the ready-made notes, and an edit in place of them', () => {
  const stock = starter('peter-gunn');
  const played: UserRiff = { ...stock, notes: [], speed: 75, clean: 0.9, bestClean: 1, playedAt: 5 };
  expect(withStored(stock, undefined)).toBe(stock);
  // Notes corrected in a later version still reach someone who has only played it.
  expect(withStored(stock, played)).toEqual({ ...stock, speed: 75, clean: 0.9, bestClean: 1, playedAt: 5 });
  const edited = { ...played, name: 'Mine', updatedAt: 9 };
  expect(withStored(stock, edited)).toBe(edited);
});

it('merges an edit on one device with practice on another, the same way round from either', () => {
  const stock = starter('peter-gunn');
  const edited: UserRiff = { ...stock, name: 'Mine', updatedAt: 10 };
  const played: UserRiff = { ...stock, speed: 80, clean: 0.5, bestClean: 0.8, playedAt: 20 };
  const both = { ...edited, speed: 80, clean: 0.5, bestClean: 0.8, playedAt: 20 };
  expect(mergeRecord('riffs', edited, played, false)).toEqual(both);
  expect(mergeRecord('riffs', played, edited, false)).toEqual(both);
  // Settled: merging again changes nothing, so two devices stop writing.
  expect(mergeRecord('riffs', both, edited, false)).toBe(both);
  const tie = { ...edited, name: 'Other' };
  expect(mergeRecord('riffs', edited, tie, false)).toEqual(mergeRecord('riffs', tie, edited, false));
});
