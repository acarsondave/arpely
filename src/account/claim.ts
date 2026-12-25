/* Which account owns the practice on this device, and what happens to it when another signs in. */
import { useSyncExternalStore } from 'react';
import type { Db, Op } from '../store/db';
import { deviceOwner, setDeviceOwner } from './deviceOwner';
import { carried, fileOf, STORES, type PracticeFile } from './practiceFile';
import { unsynced } from './sync';

/**
 * The practice here moves into the first account that signs in on this device. Signing in to a different
 * account later starts that account from its own records: the previous account's practice, already
 * synced to it, is cleared from this device instead of being merged into someone else's. Anything that
 * never reached it (a session that ended offline) is set aside in the same transaction as the clear, so
 * nothing is lost if the page closes. Whether anything is missing is read just before: a mark logged in that
 * gap can only come from another tab of this device mid sign-in. Settings offers it as a file from a tap: a download started here,
 * from the auth callback, has no user gesture and Safari may block it without a word.
 */
export async function claimDevice(d: Db, uid: string, now = new Date()): Promise<boolean> {
  const owner = deviceOwner();
  let cleared = false;
  if (owner && owner !== uid) {
    const lost = await unsynced(d, owner);
    await d.update([...STORES, 'syncBase', 'leftovers'], async (r) => {
      const ops: Op[] = [];
      const stores: PracticeFile['stores'] = {};
      for (const store of STORES) {
        const kept = Object.entries(await r.entries(store)).filter(([key]) => carried(store, key));
        stores[store] = Object.fromEntries(kept);
        for (const [key] of kept) ops.push({ store, key } as Op);
      }
      if (lost && ops.length > 0) ops.push({ store: 'leftovers', key: now.toISOString(), value: JSON.stringify(fileOf(stores, now)) });
      // Every account's base goes too: with nothing left here, one would read as everything deleted.
      for (const key of Object.keys(await r.entries('syncBase'))) ops.push({ store: 'syncBase', key });
      return { ops, result: undefined };
    });
    cleared = true;
    if (lost) notify();
  }
  setDeviceOwner(uid);
  return cleared;
}

/** Set-aside practice, oldest first, as files ready to save. */
export async function leftovers(d: Db): Promise<{ key: string; file: PracticeFile }[]> {
  const all = await d.view(['leftovers'], (r) => r.entries('leftovers'));
  return Object.keys(all)
    .sort()
    .flatMap((key) => {
      try {
        return [{ key, file: JSON.parse(all[key] ?? '') as PracticeFile }];
      } catch (err) {
        console.error('Account: skipped an unreadable set-aside copy', key, err);
        return [];
      }
    });
}

/** Saved by the person: the copy here goes. */
export async function dropLeftover(d: Db, key: string) {
  await d.commit([{ store: 'leftovers', key }]);
  notify();
}

/* Bumped on every change, so Settings reads the store again. */
let version = 0;
const listeners = new Set<() => void>();
function notify() {
  version++;
  listeners.forEach((l) => l());
}
export function useLeftoversVersion(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );
}
