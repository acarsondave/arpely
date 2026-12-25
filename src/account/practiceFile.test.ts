import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../store/db';
import { mergeRecord } from './mergeRecord';
import { exportPractice, importPractice, ImportError, parsePractice } from './practiceFile';
import { mergeRiff } from './mergeRiff';

let dbs: Db[] = [];
const fresh = async (name: string) => {
  const db = await openDb(name);
  dbs.push(db);
  return db;
};
beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
afterEach(() => {
  dbs.forEach((d) => d.close());
  dbs = [];
  vi.unstubAllGlobals();
});

const mark = (score: number) => ({ at: 1, score }) as never;
const riff = (updatedAt: number, name: string) => ({ id: 'r1', name, bpm: 80, slots: 8, bar: 8, notes: [], speed: 60, updatedAt });

describe('practice file', () => {
  it('round-trips through JSON onto a new device, without clips', async () => {
    const a = await fresh('a');
    await a.commit([
      { store: 'days', key: '2026-12-01', value: { date: '2026-12-01', marks: { t1: mark(5) }, note: 'clean G' } },
      { store: 'riffs', key: 'r1', value: riff(10, 'Box lick') },
      { store: 'clips', key: 'c1', value: { id: 'c1', check: 'x', at: 1, view: 0, seconds: 3, video: new Blob(['v']) } },
    ]);
    const file = parsePractice(JSON.stringify(await exportPractice(a)));
    expect(file.stores).not.toHaveProperty('clips');

    const b = await fresh('b');
    expect(await importPractice(b, file)).toMatchObject({ added: 1 });
    expect(await b.get('days', '2026-12-01')).toEqual({ date: '2026-12-01', marks: { t1: mark(5) }, note: 'clean G' });
    expect(await b.get('riffs', 'r1')).toMatchObject({ name: 'Box lick' });
  });

  it('keeps a played mark over a later hand tick from the other side', () => {
    const day = (m: object) => ({ date: 'd', marks: { s: m } });
    const played = day({ at: 1, seconds: 141, score: { value: 30, unit: '/min' } });
    const ticked = day({ at: 2, seconds: 141, hand: true });
    expect(mergeRecord('days', played, ticked, true)).toEqual(day({ at: 2, seconds: 141, score: { value: 30, unit: '/min' } }));
    expect(mergeRecord('days', ticked, played, true)).toEqual(day({ at: 2, seconds: 141, score: { value: 30, unit: '/min' } }));
    expect(mergeRecord('days', day({ at: 1, seconds: 141, hand: true }), ticked, true)).toEqual(ticked);
  });

  it('keeps the most clean reps of a task played on both sides, the same from either', () => {
    const day = (at: number, score: object) => ({ date: 'd', marks: { s: { at, score: { text: '', fill: 1, unit: '/min', ...score } } } });
    const cleaner = day(1, { value: 4, reps: 'cccp' });
    const later = day(2, { value: 5, reps: 'ccppp' });
    const merged = day(2, { value: 5, reps: 'ccppp', topClean: 3 });
    expect(mergeRecord('days', cleaner, later, true)).toEqual(merged);
    expect(mergeRecord('days', later, cleaner, true)).toEqual(merged);
    // Merging again changes nothing, so two devices settle.
    expect(mergeRecord('days', merged, cleaner, true)).toBe(merged);
    expect(JSON.stringify(mergeRecord('days', later, merged, true))).toBe(JSON.stringify(merged));
    expect(mergeRecord('days', later, day(1, { value: 80, unit: '%', reps: 'c'.repeat(80) }), true)).toBe(later);
    // A later run on the timer alone has no score, and doesn't wipe the one from earlier.
    const timed = { date: 'd', marks: { s: { at: 3, seconds: 60 } } };
    const both = { date: 'd', marks: { s: { at: 3, seconds: 60, score: merged.marks.s.score } } };
    expect(mergeRecord('days', timed, merged, true)).toEqual(both);
    expect(mergeRecord('days', merged, timed, true)).toEqual(both);
  });

  it('joins the tempo runs of both sides, the same from either', () => {
    const run = (at: number) => ({ bpm: 60, outcome: 'clean', manual: false, at });
    const mine = { b: [run(1), run(3)], a: [run(5)] };
    const theirs = { b: [run(1), run(2)] };
    const both = { a: [run(5)], b: [run(1), run(2), run(3)] };
    expect(JSON.stringify(mergeRecord('prefs', mine, theirs, true, 'tempo'))).toBe(JSON.stringify(both));
    expect(JSON.stringify(mergeRecord('prefs', theirs, mine, true, 'tempo'))).toBe(JSON.stringify(both));
    expect(mergeRecord('prefs', both, theirs, true, 'tempo')).toBe(both);
  });

  it('keeps practice from both sides and the newer edit of a record', async () => {
    const here = await fresh('here');
    await here.commit([
      { store: 'days', key: 'd', value: { date: 'd', marks: { t1: mark(5) } } },
      { store: 'riffs', key: 'r1', value: riff(20, 'mine, newer') },
      { store: 'prefs', key: 'capo', value: 2 },
    ]);
    const added = await importPractice(here, {
      kind: 'arpely-practice',
      version: 1,
      exportedAt: '',
      stores: {
        days: { d: { date: 'd', marks: { t1: mark(1), t2: mark(9) } } },
        riffs: { r1: riff(10, 'theirs, older') },
        prefs: { capo: 5 },
      },
    });
    expect(added).toEqual({ added: 0, changed: 1 });
    expect(await here.get('days', 'd')).toEqual({ date: 'd', marks: { t1: mark(5), t2: mark(9) } });
    expect(await here.get('riffs', 'r1')).toMatchObject({ name: 'mine, newer' });
    expect(await here.get('prefs', 'capo')).toBe(2);

    await importPractice(here, { kind: 'arpely-practice', version: 1, exportedAt: '', stores: { riffs: { r1: riff(30, 'theirs, newer') } } });
    expect(await here.get('riffs', 'r1')).toMatchObject({ name: 'theirs, newer' });
  });

  it.each([
    ['not json', '{', 'isn’t an Arpely export'],
    ['another app', JSON.stringify({ kind: 'x', version: 1, stores: {} }), 'isn’t an Arpely export'],
    ['a newer app', JSON.stringify({ kind: 'arpely-practice', version: 99, stores: {} }), 'newer Arpely'],
    ['an unknown store', JSON.stringify({ kind: 'arpely-practice', version: 1, stores: { clips: {} } }), 'damaged'],
    ['a misshapen record', JSON.stringify({ kind: 'arpely-practice', version: 1, stores: { prefs: { capo: 'two' } } }), 'damaged'],
    ['reps that miscount their score', JSON.stringify({ kind: 'arpely-practice', version: 1, stores: { days: { '2026-12-07': { date: '2026-12-07', marks: { x: { at: 1, score: { text: '3/min', fill: 1, value: 3, unit: '/min', reps: 'cp' } } } } } } }), 'damaged'],
  ])('refuses %s before writing anything', (_, text, msg) => {
    expect(() => parsePractice(text)).toThrow(ImportError);
    expect(() => parsePractice(text)).toThrow(msg);
  });
});

it('keeps the higher speed reached on either device, whichever was played last', () => {
  const here = { ...riff(1, 'Riff'), speed: 90, playedAt: 1 };
  const there = { ...riff(1, 'Riff'), speed: 65, playedAt: 2 };
  expect(mergeRiff(here, there)).toMatchObject({ speed: 90, playedAt: 2 });
  expect(mergeRiff(there, here)).toMatchObject({ speed: 90, playedAt: 2 });
});
