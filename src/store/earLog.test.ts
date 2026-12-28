import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportPractice, importPractice, parsePractice, validRecord } from '../account/practiceFile';
import { mergeSince } from '../account/mergeRecord';
import type { EarRun } from '../ear/path';
import { openDb, type Db } from './db';
import { earKey, isEarKey } from './earLog';
import { Library } from './library';

const at = (month: number, day: number) => Date.UTC(2026, month - 1, day, 18);
const learn = (when: number, right = 9): EarRun => ({ at: when, kind: 'learn', on: 'P5', level: 0, right, asked: 10, song: 'twinkle' });

let dbs: Db[] = [];
const fresh = async (name: string) => {
  const db = await openDb(name);
  dbs.push(db);
  const lib = new Library(async () => db);
  await lib.load();
  return { db, lib };
};
beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
afterEach(() => {
  dbs.forEach((d) => d.close());
  dbs = [];
  vi.unstubAllGlobals();
});

describe('the ear training log', () => {
  it('is kept a month to a record and read back as one', async () => {
    const { db, lib } = await fresh('a');
    await lib.addEarRuns([learn(at(11, 30)), learn(at(12, 1))]);
    await lib.addEarRuns([learn(at(12, 2)), learn(at(12, 1))]);
    expect(Object.keys((await db.get('meta', earKey(at(12, 1)))) ?? {})).toHaveLength(2);
    expect(Object.values(lib.get().earLog).map((r) => r.at)).toEqual([at(11, 30), at(12, 1), at(12, 2)]);

    const again = new Library(async () => db);
    await again.load();
    expect(again.get().earLog).toEqual(lib.get().earLog);
  });

  it('keeps no undefined value, and what another tab added since', async () => {
    const { db, lib } = await fresh('a');
    const tab = new Library(async () => db);
    await tab.load();
    await lib.addEarRuns([{ ...learn(at(12, 1)), quiet: undefined }]);
    await tab.addEarRuns([learn(at(12, 2))]);
    const stored = (await db.get('meta', earKey(at(12, 1)))) ?? {};
    expect(Object.keys(stored)).toHaveLength(2);
    expect(Object.values(stored).flatMap((r) => Object.values(r))).not.toContain(undefined);
  });

  it('joins what two devices did, from either side and from a file', async () => {
    const a = await fresh('a');
    const b = await fresh('b');
    const key = earKey(at(12, 1));
    await a.lib.addEarRuns([learn(at(12, 1))]);
    await b.lib.addEarRuns([learn(at(12, 2))]);
    const [mine, theirs] = [await a.db.get('meta', key), await b.db.get('meta', key)];
    const both = mergeSince('meta', mine, theirs, '{}', true, key);
    expect(Object.keys(both as object)).toHaveLength(2);
    expect(both).toEqual(mergeSince('meta', theirs, mine, '{}', true, key));
    expect(mergeSince('meta', both, theirs, '{}', true, key)).toBe(both);

    await importPractice(b.db, parsePractice(JSON.stringify(await exportPractice(a.db))));
    await b.lib.load();
    expect(b.lib.get().earLog).toEqual(both);
  });

  it('takes only its own kind of record', () => {
    expect(isEarKey('earLog:2026-12')).toBe(true);
    expect(isEarKey('earLog')).toBe(false);
    expect(validRecord('meta', 'earLog:2026-12', { a: learn(1) })).toBe(true);
    expect(validRecord('meta', 'earLog:2026-12', { a: 3 })).toBe(false);
    expect(validRecord('meta', 'earLog:2026-12', [])).toBe(false);
  });
});
