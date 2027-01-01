/**
 * Where the diagnostics sessions live between visits: their own IndexedDB database, apart from the app's
 * practice data, so a failure here can never block or corrupt practice. Newest KEEP sessions, about STORE_BYTES.
 */

/**
 * One stored session; `bytes` is the recorder's estimate of its JSON size, so the cap needs no serialising.
 * `exported`: when a saved file took all of it. It stays until a later file is saved, in case that one was lost.
 */
export type StoredSession = { id: number; bytes: number; last?: number; exported?: number } & Record<string, unknown>;

const NAME = 'arpely-diagnostics';
const STORE = 'sessions';
/** A sitting is drills less than two minutes apart, so one evening can be three of them: this is a week or two. */
const KEEP = 30;
/** One sitting, rewritten every 15 s while it lasts. */
export const MAX_BYTES = 3_000_000;
/** All of them together, and the file. */
export const STORE_BYTES = 8_000_000;
/** The sitting the old ones last made room for: reading them all on every save would cost a practising phone too much. */
let roomFor: number | null = null;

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

function settled(tx: IDBTransaction): Promise<void> {
  const over = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write failed'));
  });
  // A refused request is thrown first; the abort it causes is the same failure, already told.
  over.catch(() => undefined);
  return over;
}

/**
 * Writes `s`. A sitting's first save also drops the oldest past KEEP, or past STORE_BYTES together: those already
 * exported first, and never `s` itself.
 */
export async function saveSession(s: StoredSession): Promise<void> {
  const d = await db();
  const tx = d.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const over = settled(tx);
  const put = done(store.put(s));
  if (roomFor === s.id) return void (await Promise.all([put, over]));
  // Both together, so a refused save reports its own reason and not the read it cancelled.
  const [, all] = (await Promise.all([put, done(store.getAll())])) as [unknown, StoredSession[]];
  all.sort((a, b) => Number(!!a.exported) - Number(!!b.exported) || b.id - a.id);
  let total = 0;
  for (const [i, row] of all.entries()) {
    total += row.bytes;
    if (row.id !== s.id && (i >= KEEP || total > STORE_BYTES)) store.delete(row.id);
  }
  await over;
  roomFor = s.id;
}

/** A file holding `taken` was saved at `at`. Those sittings are marked, unless one went on since; what an earlier file took goes now. */
export async function markExported(taken: readonly { id: number; last?: number | undefined }[], at: number): Promise<void> {
  const d = await db();
  const tx = d.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const over = settled(tx);
  const last = new Map(taken.map((s) => [s.id, s.last]));
  for (const row of (await done(store.getAll())) as StoredSession[]) {
    if (!last.has(row.id)) {
      if (row.exported) store.delete(row.id);
    } else if (last.get(row.id) === row.last) store.put({ ...row, exported: at });
  }
  await over;
}

/** Every stored session, oldest first. */
export async function loadSessions(): Promise<StoredSession[]> {
  const d = await db();
  const all = (await done(d.transaction(STORE).objectStore(STORE).getAll())) as StoredSession[];
  return all.sort((a, b) => a.id - b.id);
}
