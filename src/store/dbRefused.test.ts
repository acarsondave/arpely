import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadSessions, saveSession } from '../audio/diagnosticsStore';
import { openDb, type Db } from './db';

/* A browser can refuse one write on its request, before the transaction ends: Safari does for a full device and for
   videos in a private window. The reason has to reach the screen, and the writes beside it must not land. */

let db: Db;
beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  db = await openDb('t');
});
afterEach(() => {
  db.close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The next put fails on its request, through the fake database's own request runner. */
function refuseNextPut(reason: string) {
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(function (this: IDBObjectStore) {
    const refuse = () => {
      throw new DOMException('refused', reason);
    };
    return (this.transaction as unknown as { _execRequestAsync(run: object): IDBRequest })._execRequestAsync({ source: this, operation: refuse });
  } as never);
}

it('a full device reported on the request is still quota', async () => {
  refuseNextPut('QuotaExceededError');
  await expect(db.put('prefs', 'inputDeviceId', 'usb')).rejects.toMatchObject({ failure: 'quota' });
});

it('a commit whose second write throws keeps neither', async () => {
  const bad = { store: 'prefs', key: 'b', value: () => undefined } as never;
  await expect(db.commit([{ store: 'prefs', key: 'inputDeviceId', value: 'usb' }, bad])).rejects.toMatchObject({ name: 'DataCloneError' });
  expect(await db.get('prefs', 'inputDeviceId')).toBeUndefined();
});

it('a refused diagnostics save reports its own reason', async () => {
  await loadSessions();
  refuseNextPut('QuotaExceededError');
  await expect(saveSession({ id: 1, bytes: 1 } as never)).rejects.toMatchObject({ name: 'QuotaExceededError' });
});
