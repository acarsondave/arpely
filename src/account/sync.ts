/* Account sync: the practice on this device, copied to Firestore under the signed-in account and
   kept in step with the account's other devices. IndexedDB stays the source every screen reads; this module
   only moves records between it and `users/{uid}/records`, one document per record.

   - Each document as this device last matched it (the base) is kept in IndexedDB per account. A record
     unchanged here since then takes the account's copy as is, and one deleted on another device while this
     one was closed stays deleted.
   - The first sign-in on a device has no base: both sides merge (practiceFile.mergeRecord: days keep every
     mark, tempo runs join, newer edits win, this device's app state wins) and what the account lacks uploads.
   - After that, each local write uploads the records that changed, and each change from another device is
     merged in and the screens re-read.
   - An upload replaces the account's copy only while that copy is the one this device last matched, checked
     in a transaction. If another device got there first (this one was offline), the two are merged and the
     result uploads: days and tempo runs keep both sides; routines, songs, timings and prefs the newer edit.
     A pref's time is in the `edited` pref, which changes in the same write and so uploads with it. App
     state (meta) has no time, so there the account's copy wins.
   - Uploads and merges run one at a time, in the order they came. One that stalls is given up on
     (upload.ts), so changes from other devices aren't held behind it.
   - Values are stored as JSON text: Firestore rejects `undefined` and nested arrays, which records hold. */
import { useSyncExternalStore } from 'react';
import type { Firestore } from 'firebase/firestore';
import { isDraft } from '../plan/lessonChart';
import { writes, type Db, type Op, type SavedSong } from '../store/db';
import type { ImportRecord } from '../store/lessonSong';
import { mergeSince, timesOf } from './mergeRecord';
import { carried, STORES, type SyncedStore } from './practiceFile';
import { EDITED, isPref, recordIn, uploads, type RemoteDoc } from './upload';

export type SyncStatus = 'syncing' | 'synced' | 'offline' | 'failed';

/** A record's document id: store and key, with the key escaped so a `/` can't nest it. */
const idOf = (store: SyncedStore, key: string) => `${store}:${encodeURIComponent(key)}`;
/** Whether this build carries the record behind a document id. A newer build's records are left alone. */
const ours = (id: string) => {
  const [store, raw] = id.split(/:(.*)/s) as [string, string];
  return (STORES as readonly string[]).includes(store) && carried(store as SyncedStore, decodeURIComponent(raw));
};
const IMPORTS = 2;
/** The order a document uploads in. */
const rank = (id: string) => (isPref(id) ? 0 : /^(lessons|readings):/.test(id) ? IMPORTS : 1);
/** Uploads run at most this often while someone is practising: one batch per burst of writes. */
const PUSH_DELAY_MS = 1500;
/** firestore.rules' cap on a record's JSON, in characters. */
const MAX_VALUE = 300_000;
/** A failed upload or listener tries again after this. */
const RETRY_MS = 15_000;
/** Sign-out waits this long for the last upload; offline, Firestore would wait for ever. */
const FLUSH_MS = 10_000;

/** Charts nobody saved whose lesson was removed since on another device, which had no chart yet to delete with it. */
function thrownAway(songs: Record<string, unknown>, lessons: Record<string, unknown>): Op[] {
  return (Object.values(lessons) as ImportRecord[]).flatMap((l): Op[] => {
    const song = l.ended === 'removed' ? (songs[l.id] as SavedSong | undefined) : undefined;
    return song && isDraft(song) && song.updatedAt < l.updatedAt ? [{ store: 'songs', key: l.id }, { store: 'readings', key: l.id }] : [];
  });
}

/** Every carried record on this device, by document id, as JSON. */
async function local(d: Db) {
  const out = new Map<string, { store: SyncedStore; key: string; json: string }>();
  await d.view([...STORES], async (r) => {
    for (const store of STORES) {
      for (const [key, value] of Object.entries(await r.entries(store))) {
        if (carried(store, key)) out.set(idOf(store, key), { store, key, json: JSON.stringify(value) });
      }
    }
  });
  return out;
}

/** The account's documents as this device last matched them, by document id. */
async function baseOf(d: Db, uid: string) {
  const all = await d.view(['syncBase'], (r) => r.entries('syncBase'));
  const prefix = `${uid}/`;
  return new Map(Object.entries(all).flatMap(([k, v]) => (k.startsWith(prefix) ? [[k.slice(prefix.length), v] as const] : [])));
}

const baseOp = (uid: string, id: string, value: string | null): Op =>
  value === null ? { store: 'syncBase', key: `${uid}/${id}` } : { store: 'syncBase', key: `${uid}/${id}`, value };

/** Changes made here that never reached the account `uid`: anything that differs from its base. */
export async function unsynced(d: Db, uid: string): Promise<boolean> {
  const [mine, base] = await Promise.all([local(d), baseOf(d, uid)]);
  // A record too large to upload never reaches the account either.
  for (const [id, r] of mine) if (base.get(id) !== r.json) return true;
  for (const id of base.keys()) if (!mine.has(id) && ours(id)) return true;
  return false;
}

type Options = {
  fs: Firestore;
  uid: string;
  db: () => Promise<Db>;
  /** Called after remote changes land in IndexedDB, so the screens read again. */
  onApplied: () => void;
  onStatus: (s: SyncStatus) => void;
};

export type Sync = {
  /** Uploads what's waiting, or rejects if it can't reach the account soon. Sign-out asks first. */
  flush: () => Promise<void>;
  stop: () => void;
};

/** Starts syncing one account. */
export async function startSync({ fs, uid, db, onApplied, onStatus }: Options): Promise<Sync> {
  const f = await import('firebase/firestore');
  const records = f.collection(fs, 'users', uid, 'records');
  /** The base: what the account holds, as this device last matched it (id → JSON). Uploads are the difference. */
  const remote = await baseOf(await db(), uid);
  const { write, current, landed, sent, unsure } = uploads(f, fs, records, remote);
  let ready = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pushing: Promise<void> | null = null;
  let again = false;
  /** The account's rules refuse imports: they stay on this device until sync next starts or listens again, and hold nothing else up. */
  let withoutImports = false;
  /** The last upload or merge queued: each starts when the one before it ends. */
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = last.then(work);
    last = mine.catch(() => {});
    return mine;
  };
  let off: (() => void) | undefined;
  /** Bumped by every listen(), so a merge still running for a listener already replaced does nothing. */
  let generation = 0;
  let relisten: ReturnType<typeof setTimeout> | undefined;

  const status = (s: SyncStatus) => !stopped && onStatus(typeof navigator !== 'undefined' && !navigator.onLine && s !== 'synced' ? 'offline' : s);

  /** Uploads what changed here since the account last matched, and deletes what was deleted here. */
  function push(): Promise<void> {
    if (pushing) {
      again = true;
      return pushing;
    }
    pushing = inTurn(async () => {
      while (!stopped) {
        again = false;
        const d = await db();
        const mine = await local(d);
        const ops: [string, RemoteDoc | null][] = [];
        for (const [id, r] of mine) {
          // One put back after a failed upload is written again, so the failed value can't count as ours later.
          if (remote.get(id) === r.json && !unsure.has(id)) continue;
          // firestore.rules refuses these, and one refusal fails the whole batch on every retry.
          if (r.json.length >= MAX_VALUE) console.error('Account sync: record too large to upload', id);
          else ops.push([id, { store: r.store, key: r.key, value: r.json }]);
        }
        for (const id of new Set([...remote.keys(), ...unsure.keys()])) if (!mine.has(id) && ours(id)) ops.push([id, null]);
        // Prefs first, so they share a transaction and none uploads without its edit time. Imports last and apart:
        // an account that refuses them must still take the practice.
        ops.sort(([a], [b]) => rank(a) - rank(b));
        const practice = ops.filter(([id]) => rank(id) < IMPORTS).length;
        if (withoutImports) ops.length = practice;
        if (ops.length === 0) {
          if (again) continue;
          break;
        }
        status('syncing');
        // Small enough for one transaction to read and write at once.
        for (let i = 0, to: number; i < ops.length; i = to) {
          to = Math.min(i + 100, i < practice ? practice : ops.length);
          const part = ops.slice(i, to);
          const moved = await write(part).catch((err: unknown) => {
            if (i < practice || (err as { code?: unknown } | null)?.code !== 'permission-denied') throw err;
            console.error('Account sync: the account doesn’t take imports', err);
            withoutImports = true;
            return null;
          });
          // Signed out meanwhile: this device may already hold another account's practice.
          if (stopped) return;
          if (!moved) break;
          const wrote = part.filter(([id]) => !moved.some((m) => m.id === id));
          for (const [id, doc] of wrote) {
            sent.add(id);
            if (doc) remote.set(id, doc.value);
            else remote.delete(id);
          }
          // If the app closes before this write, the next launch merges against the older base.
          if (wrote.length > 0) await d.commit(wrote.map(([id, doc]) => baseOp(uid, id, doc?.value ?? null)));
          if (moved.length > 0) {
            for (const { id } of moved) sent.add(id);
            await apply(moved, true);
            again = true;
          }
        }
        if (!again) break;
      }
    }).finally(() => {
      pushing = null;
    });
    return pushing;
  }

  function schedule(delay = PUSH_DELAY_MS) {
    if (!ready || stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      // Nothing can upload offline; coming back online schedules again.
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return status('offline');
      push().then(
        () => status('synced'),
        (err: unknown) => {
          console.error('Account sync: upload failed', err);
          status('failed');
          schedule(RETRY_MS);
        },
      );
    }, delay);
  }

  /**
   * Merges documents from the account into IndexedDB (mergeSince), and records them as the base, in one
   * transaction.
   */
  async function apply(docs: { id: string; doc: RemoteDoc | null }[], live: boolean) {
    const d = await db();
    landed(docs);
    // A pref and its edit time change together, so a changed pref's time is beside it here or already matched.
    const edited = docs.find((c) => c.id === EDITED)?.doc;
    const theirPrefs = { edited: edited ? recordIn(edited) : JSON.parse(remote.get(EDITED) ?? '{}') };
    const { changed, matched } = await d.update([...STORES, 'syncBase'], async (r) => {
      const ops: Op[] = [];
      const base: Op[] = [];
      const matched: { id: string; value: string | null }[] = [];
      const here = new Map<SyncedStore, Record<string, unknown>>();
      for (const { id, doc } of docs) {
        const [store, raw] = doc ? [doc.store, doc.key] : (id.split(/:(.*)/s) as [SyncedStore, string]);
        const key = doc ? raw : decodeURIComponent(raw);
        const known = (STORES as readonly string[]).includes(store) && carried(store, key);
        let theirs: unknown;
        if (doc && known) {
          theirs = recordIn(doc);
          // One broken document is skipped, not allowed to stop the rest, and never counted as matched:
          // that would let the next upload delete it.
          if (theirs === undefined) {
            console.error('Account sync: skipped a malformed record', id);
            continue;
          }
        }
        // A newer build's store: a base for it would read as deleted here once this app is updated.
        if (doc && !known) continue;
        matched.push({ id, value: doc?.value ?? null });
        base.push(baseOp(uid, id, doc?.value ?? null));
        if (!known) continue;
        if (!here.has(store)) here.set(store, await r.entries(store));
        const all = here.get(store) ?? {};
        const mine = all[key];
        const next = mergeSince(store, mine, theirs, remote.get(id), live, key, store === 'prefs' ? timesOf(key, all, theirPrefs) : undefined);
        if (next === mine) continue;
        ops.push({ store, key, value: next } as Op);
        // Not a pref: the ones after it are still compared by the times they had here.
        if (store !== 'prefs') all[key] = next;
      }
      ops.push(...thrownAway(here.get('songs') ?? (await r.entries('songs')), here.get('lessons') ?? (await r.entries('lessons'))));
      return { ops: [...ops, ...base], result: { changed: ops.length > 0, matched } };
    });
    for (const { id, value } of matched) {
      if (value === null) remote.delete(id);
      else remote.set(id, value);
    }
    if (changed) onApplied();
  }

  /** Listens to the account. A failed listener or merge listens again from scratch after a pause. */
  function listen() {
    off?.();
    clearTimeout(relisten);
    ready = false;
    withoutImports = false;
    const gen = ++generation;
    const retryLater = () => {
      off?.();
      off = undefined;
      status('failed');
      if (!stopped) relisten = setTimeout(listen, RETRY_MS);
    };
    off = f.onSnapshot(
      records,
      { includeMetadataChanges: true },
      (snap) => {
        const first = !ready;
        // Launching offline answers from the local cache first: merging that as the first merge would
        // push this device over newer records the account holds. Wait for the server.
        if (first && snap.metadata.fromCache) return status(navigator.onLine ? 'syncing' : 'offline');
        // Read in turn: an upload of ours that just landed is then already matched, and its echo is no change.
        inTurn(async () => {
          if (gen !== generation) return;
          const docs: { id: string; doc: RemoteDoc | null }[] = [];
          if (first) {
            for (const d of snap.docs) docs.push({ id: d.id, doc: d.data() as RemoteDoc });
            // In the base but gone from the account: deleted on another device since this one last matched.
            const there = new Set(snap.docs.map((d) => d.id));
            for (const id of remote.keys()) if (!there.has(id)) docs.push({ id, doc: null });
          } else {
            for (const c of snap.docChanges()) {
              const doc = c.type === 'removed' ? null : (c.doc.data() as RemoteDoc);
              if ((remote.get(c.doc.id) ?? null) !== (doc?.value ?? null)) docs.push({ id: c.doc.id, doc });
            }
            if (docs.length === 0) return;
          }
          const now = await current(docs);
          if (gen !== generation) return;
          await apply(now, !first);
          if (gen !== generation) return;
          ready = true;
          // 'synced' comes from the upload that follows, not before it.
          schedule(first ? 0 : PUSH_DELAY_MS);
        }).catch(
          (err: unknown) => {
            console.error('Account sync: applying changes failed', err);
            if (gen === generation) retryLater();
          },
        );
      },
      (err) => {
        console.error('Account sync: listening failed', err);
        retryLater();
      },
    );
  }
  listen();

  const onWrite = (stores: readonly string[]) => {
    if (stores.some((s) => (STORES as readonly string[]).includes(s))) schedule();
  };
  const onOnline = () => (ready ? schedule(0) : listen());
  const onOffline = () => status('offline');
  writes.add(onWrite);
  retry = onOnline;
  if (typeof window !== 'undefined') {
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
  }
  status('syncing');

  return {
    flush: async () => {
      clearTimeout(timer);
      // Before the first merge nothing can upload: only a device with nothing new can leave.
      if (!ready) {
        if (await unsynced(await db(), uid)) throw new Error('Account sync: not connected');
        return;
      }
      let late: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([push(), new Promise((_, reject) => (late = setTimeout(() => reject(new Error('Account sync: upload timed out')), FLUSH_MS)))]);
      } catch (err) {
        status('failed');
        schedule(RETRY_MS);
        throw err;
      } finally {
        clearTimeout(late);
      }
    },
    stop: () => {
      stopped = true;
      generation++;
      clearTimeout(timer);
      clearTimeout(relisten);
      off?.();
      writes.delete(onWrite);
      if (retry === onOnline) retry = null;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      }
    },
  };
}

let retry: (() => void) | null = null;
/** The Retry in the sync details: uploads, or listens again, now instead of at the next 15-second try. */
export const retrySync = () => retry?.();
/** A sync that couldn't start retries through the same Retry. */
export const onRetry = (fn: (() => void) | null) => {
  retry = fn;
};

let current: SyncStatus = 'syncing';
const listeners = new Set<() => void>();
export function setSyncStatus(s: SyncStatus) {
  if (s === current) return;
  current = s;
  listeners.forEach((l) => l());
}
export function useSync(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
