import { openDb, type Db, type Prefs } from './db';

let shared: Promise<Db> | null = null;

/**
 * The app's connection, opened on first use. A failed open is retried on the next call, not cached,
 * and a connection that was closed (another tab upgraded, site data cleared) is replaced.
 */
export async function appDb(): Promise<Db> {
  if (shared) {
    const db = await shared;
    if (db.open) return db;
    shared = null;
  }
  const opening = openDb();
  shared = opening;
  opening.catch(() => {
    if (shared === opening) shared = null;
  });
  return opening;
}

export async function getPref<K extends keyof Prefs>(key: K): Promise<Prefs[K] | undefined> {
  const db = await appDb();
  return (await db.get('prefs', key)) as Prefs[K] | undefined;
}

/** Prefs that describe this device (its mic, camera and notifications), so they never leave it. */
export const DEVICE_PREFS = ['inputDeviceId', 'reminder', 'videoQuality', 'micTipSeen', 'earQuiet', 'headphoneDelays'] as const;
/** Saved without an edit time: device prefs never sync, and tempo runs each carry their own. */
const UNTIMED: readonly string[] = [...DEVICE_PREFS, 'tempo'];

/** Saves a pref with the time of the edit, in one write, so sync can tell which device changed it last. */
export async function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): Promise<void> {
  const db = await appDb();
  if (UNTIMED.includes(key)) return db.put('prefs', key, value);
  await db.update(['prefs'], async (r) => {
    const edited = (await r.get('prefs', 'edited')) as Prefs['edited'] | undefined;
    return { ops: [{ store: 'prefs', key, value }, { store: 'prefs', key: 'edited', value: { ...edited, [key]: Date.now() } }], result: undefined };
  });
}
