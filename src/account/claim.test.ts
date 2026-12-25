import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../store/db';
import { claimDevice, dropLeftover, leftovers } from './claim';

let db: Db;
const store = new Map<string, string>();
const day = (date: string) => ({ date, marks: { t1: { at: 1, score: 5 } } });

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  db = await openDb('claim');
});
afterEach(() => {
  db.close();
  vi.unstubAllGlobals();
});

describe('claiming the device for an account', () => {
  it('keeps the practice for the first account, and clears it for the next one', async () => {
    await db.commit([{ store: 'days', key: '2026-12-01', value: day('2026-12-01') as never }]);
    expect(await claimDevice(db, 'u1')).toBe(false);
    expect(await db.get('days', '2026-12-01')).toBeTruthy();
    // u1 never matched the account, so this practice never uploaded: it is set aside, once.
    expect(await claimDevice(db, 'u2', new Date('2026-12-10T09:00:00Z'))).toBe(true);
    expect(await db.get('days', '2026-12-01')).toBeUndefined();
    expect(await claimDevice(db, 'u2')).toBe(false);
    const kept = await leftovers(db);
    expect(kept.map((l) => Object.keys(l.file.stores.days ?? {}))).toEqual([['2026-12-01']]);
    await dropLeftover(db, kept[0]?.key ?? '');
    expect(await leftovers(db)).toEqual([]);
  });

  it('sets nothing aside when the previous account has everything', async () => {
    await claimDevice(db, 'u1');
    await db.commit([
      { store: 'days', key: '2026-12-01', value: day('2026-12-01') as never },
      { store: 'syncBase', key: `u1/days:2026-12-01`, value: JSON.stringify(day('2026-12-01')) },
    ]);
    await claimDevice(db, 'u2');
    expect(await leftovers(db)).toEqual([]);
    expect(await db.get('syncBase', 'u1/days:2026-12-01')).toBeUndefined();
  });

  it('leaves no base from an earlier account, which would read as its records deleted here', async () => {
    await claimDevice(db, 'u2');
    await db.commit([{ store: 'syncBase', key: 'u1/days:2026-12-01', value: JSON.stringify(day('2026-12-01')) }]);
    await claimDevice(db, 'u1');
    expect(await db.get('syncBase', 'u1/days:2026-12-01')).toBeUndefined();
  });
});
