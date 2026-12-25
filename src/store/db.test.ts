import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIGRATIONS, openDb, StorageError, type Db, type Migration } from './db';

let open: Db[] = [];
const track = (db: Db) => {
  open.push(db);
  return db;
};

beforeEach(() => {
  // A fresh, empty database per test, as on a new device.
  vi.stubGlobal('indexedDB', new IDBFactory());
});
afterEach(() => {
  open.forEach((db) => db.close());
  open = [];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function failureOf(p: Promise<unknown>) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(StorageError);
  return (err as StorageError).failure;
}

describe('on-device storage', () => {
  it('reads back what was written, across a reopen', async () => {
    const db = await openDb('t');
    await db.put('prefs', 'inputDeviceId', 'usb-interface');
    db.close();
    const again = track(await openDb('t'));
    expect(await again.get('prefs', 'inputDeviceId')).toBe('usb-interface');
    expect(await again.get('prefs', 'missing' as 'inputDeviceId')).toBeUndefined();
  });

  it('keeps existing data when an app update adds a schema version', async () => {
    const v1 = await openDb('t', MIGRATIONS);
    await v1.put('prefs', 'inputDeviceId', 'usb-interface');
    v1.close();

    const addStore: Migration = (db) => {
      db.createObjectStore('later');
    };
    const v2 = track(await openDb('t', [...MIGRATIONS, addStore]));
    expect(await v2.get('prefs', 'inputDeviceId')).toBe('usb-interface');
  });

  it('runs only the migrations a device has not seen', async () => {
    const ran: number[] = [];
    const steps: Migration[] = [0, 1, 2].map((n) => (db) => {
      ran.push(n);
      db.createObjectStore(`s${n}`);
    });
    (await openDb('t', steps.slice(0, 1))).close();
    track(await openDb('t', steps));
    expect(ran).toEqual([0, 1, 2]);
  });

  it('reports storage as unavailable when the browser has no IndexedDB', async () => {
    vi.stubGlobal('indexedDB', undefined);
    expect(await failureOf(openDb('t'))).toBe('unavailable');
  });

  it('reports storage as unavailable when the browser refuses it (Firefox private windows)', async () => {
    const refusing = new IDBFactory();
    refusing.open = () => {
      throw new DOMException('A mutation operation was attempted on a database that did not allow mutations.', 'InvalidStateError');
    };
    vi.stubGlobal('indexedDB', refusing);
    expect(await failureOf(openDb('t'))).toBe('unavailable');
  });

  it('reports an old tab, not a crash, when the data is from a newer app version', async () => {
    track(await openDb('t', [...MIGRATIONS, () => undefined])).close();
    expect(await failureOf(openDb('t', MIGRATIONS))).toBe('outdated');
  });

  it('reports blocked when another tab holds the old version open', async () => {
    const other = track(await openDb('t'));
    // An old tab without the versionchange handler: it never lets go.
    (other as unknown as { db: IDBDatabase }).db.onversionchange = null;
    expect(await failureOf(openDb('t', [...MIGRATIONS, () => undefined]))).toBe('blocked');
  });

  it('steps aside when a newer tab upgrades, then says this tab is outdated', async () => {
    const old = track(await openDb('t'));
    const newer = track(await openDb('t', [...MIGRATIONS, () => undefined]));
    await newer.put('prefs', 'inputDeviceId', 'usb-interface');
    expect(old.open).toBe(false);
    expect(await failureOf(old.get('prefs', 'inputDeviceId'))).toBe('outdated');
  });

  it('reports a full device as quota, not a generic failure', async () => {
    const db = track(await openDb('t'));
    const idb = (db as unknown as { db: IDBDatabase }).db;
    const realTransaction = idb.transaction.bind(idb);
    // What browsers do when over quota: the write's transaction aborts with QuotaExceededError.
    vi.spyOn(idb, 'transaction').mockImplementation((...args: Parameters<IDBDatabase['transaction']>) => {
      const tx = realTransaction(...args);
      queueMicrotask(() => {
        Object.defineProperty(tx, 'error', { value: new DOMException('Quota exceeded', 'QuotaExceededError') });
        tx.onabort?.call(tx, new Event('abort'));
      });
      return tx;
    });
    expect(await failureOf(db.put('prefs', 'inputDeviceId', 'usb-interface'))).toBe('quota');
  });

  it('reports an error instead of hanging when the connection was closed', async () => {
    const db = await openDb('t');
    db.close();
    expect(await failureOf(db.get('prefs', 'inputDeviceId'))).toBe('unavailable');
  });
});
