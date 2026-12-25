/**
 * Where the diagnostics sessions live between visits: their own IndexedDB database, apart from the app's
 * practice data, so a failure here can never block or corrupt practice. Newest KEEP sessions, about MAX_BYTES.
 */

/** One stored session; `bytes` is the recorder's estimate of its JSON size, so the cap needs no serialising. */
export type StoredSession = { id: number; bytes: number } & Record<string, unknown>;

const NAME = 'arpely-diagnostics';
const STORE = 'sessions';
const KEEP = 5;
export const MAX_BYTES = 3_000_000;

let opening: Promise<IDBDatabase> | null = null;

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function db(): Promise<IDBDatabase> {
  if (opening) return opening;
  const p = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('No IndexedDB'));
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => {
      const d = req.result;
      // Site data cleared or another tab upgrading: forget this connection so the next save reopens.
      d.onclose = d.onversionchange = () => {
        d.close();
        if (opening === p) opening = null;
      };
      resolve(d);
    };
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
  opening = p;
  p.catch(() => {
    if (opening === p) opening = null;
  });
  return p;
}

/** Writes `s`, then drops the oldest sessions past KEEP, or past MAX_BYTES together (never `s` itself). */
export async function saveSession(s: StoredSession): Promise<void> {
  const d = await db();
  const tx = d.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  // Both together, so a refused save reports its own reason and not the read it cancelled.
  const [, all] = (await Promise.all([done(store.put(s)), done(store.getAll())])) as [unknown, StoredSession[]];
  all.sort((a, b) => b.id - a.id);
  let total = 0;
  for (const [i, row] of all.entries()) {
    total += row.bytes;
    if (row.id !== s.id && (i >= KEEP || total > MAX_BYTES)) store.delete(row.id);
  }
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write failed'));
  });
}

/** Every stored session, oldest first. */
export async function loadSessions(): Promise<StoredSession[]> {
  const d = await db();
  const all = (await done(d.transaction(STORE).objectStore(STORE).getAll())) as StoredSession[];
  return all.sort((a, b) => a.id - b.id);
}
