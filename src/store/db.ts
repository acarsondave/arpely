import type { ImportRecord, LessonSong } from './lessonSong';
import type { DayLog, Meta, Routine, RoutineVersion } from './model';
import type { Prefs } from './prefTypes';
import type { ChordName } from './chords';
import { apply, done, failureOf, request, StorageError, undo, type StorageFailure } from './tx';

// The preference types moved to ./prefTypes; they stay importable from here, where callers already have them.
export type { FilmSchedule, GuitarKind, Prefs, Reminder, VideoQuality } from './prefTypes';
export { StorageError, type StorageFailure } from './tx';

/**
 * The on-device database. Everything the app keeps
 * lives here, behind a versioned schema and typed stores.
 */

/**
 * A song's sections tapped against one recording (the timing editor). `at[i]` is where section i's
 * first downbeat lands, `end` where the last bar ends, in video seconds; null until tapped. Kept per
 * video, so taps against one upload never steer the chart over another.
 */
export type SongTiming = { songId: string; videoId: string; at: (number | null)[]; end: number | null; beatsPerBar: number; /** The chart the taps were made on (timings.ts layoutOf); unset on timings saved before songs could change under them. */ layout?: string; /** When it was last changed (ms); unset on timings saved before sync compared them. */ updatedAt?: number };

/**
 * One filmed clip from a technique check. The video stays on this device: nothing uploads it.
 * `check` groups the views filmed in one sitting.
 */
export type Clip = {
  id: string;
  check: string;
  /** When filming finished, ms since epoch. */
  at: number;
  /** 0 front, 1 fretting hand, 2 picking hand. */
  view: 0 | 1 | 2;
  seconds: number;
  video: Blob;
  /** Pinned in Footage. Optional, so clips kept before pinning existed read as unpinned. */
  kept?: boolean;
  /** Which lane of Settings' usage bar it fills. Unset is technique: the technique check is all that films so far. */
  lane?: 'songs' | 'technique';
};

/**
 * A chart written in the song editor: the built-in charts' shape, minus what only a checked sheet can
 * claim (strum phrases, lessons, arrangement notes). Chords only, never lyrics.
 */
export type UserSong = {
  id: string;
  title: string;
  artist: string;
  capo: number;
  bpm: number;
  beatsPerBar: 3 | 4 | 6;
  /** The song's strum, one symbol per slot; a bar's own strum overrides it. */
  strum: string;
  /** `then` holds the chords a bar changes to partway, each with the 0-based beat it starts on. */
  sections: { label: string; bars: { chord: ChordName; then?: readonly { chord: ChordName; at: number }[]; strum?: string; tag?: string }[] }[];
  youtubeId?: string;
  updatedAt: number;
};

/** A riff entered in the riff editor: tab notes (s 0 = high e, f fret, t eighth slot) and how far it has come. */
export type UserRiff = {
  id: string;
  name: string;
  /** Full speed, in slots a minute: `beat` slots make a beat. */
  bpm: number;
  /**
   * Full speed in beats a minute, what the player set. Absent on a song's tab (the song has the tempo) and on riffs from
   * versions that showed `bpm` as beats. Those versions also write over `bpm` in an edit but leave this alone.
   */
  tempo?: number;
  slots: number;
  bar: number;
  /** Slots in a beat; absent on riffs saved before it was kept, which read it from `bar`. */
  beat?: number;
  notes: { s: number; f: number; t: number }[];
  /** How notes are played (hammer-ons, slides, bends, muted strings); absent when the tab has none. */
  marks?: { s: number; t: number; k: 'h' | 'p' | '/' | '\\' | 'b' | '~' | 'x'; to?: number }[];
  /** The song this is the tab of: its bars line up with the chart's, bar for bar. */
  songId?: string;
  /** Speed reached, percent of `bpm`: where the next drill starts. */
  speed: number;
  /** Notes clean on the last pass played, 0-1; absent until played. */
  clean?: number;
  /** The best session's notes clean, 0-1: the result's "best" line. */
  bestClean?: number;
  playedAt?: number;
  /** When its notes were last edited; 0 on a ready-made riff that has only been played. */
  updatedAt: number;
};

/** A song of the user's own: a chart from the editor, or one read from a lesson. */
export type SavedSong = UserSong | LessonSong;

/** Stores and the type of what each holds. Values are keyed out of line by string. */
type Schema = {
  prefs: Prefs[keyof Prefs];
  /** Routines with their tasks, keyed by routine id. */
  routines: Routine;
  /** One record per local calendar day that has anything logged, keyed by its YYYY-MM-DD date. */
  days: DayLog;
  /** Routine versions kept before an edit or a delete, keyed by version id. */
  history: RoutineVersion;
  /** Single app records (active routine, onboarding, undo, Quick Paths memory), keyed by name. */
  meta: Meta[keyof Meta];
  /** Song timings, keyed by song id; an edited built-in song's own taps by timingKey (timings.ts). */
  timings: SongTiming;
  /** Songs written in the editor or read from a lesson, keyed by song id. */
  songs: SavedSong;
  /** Technique-check clips, keyed by clip id. */
  clips: Clip;
  /** Riffs entered in the riff editor, keyed by riff id. */
  riffs: UserRiff;
  /** Lessons being imported, and the ones done with, keyed by the id of the song each becomes. */
  lessons: ImportRecord;
  /** What was first read from each lesson, untouched, keyed by song id: a second reading is compared with it. */
  readings: unknown;
  /** Account sync's copy of each document as this device last matched it, keyed `uid/docId`, as JSON. It
      tells a record deleted on another device from one never uploaded. Never exported or synced. */
  syncBase: string;
  /** A previous account's never-uploaded practice, set aside at an account switch: export JSON, keyed by when. */
  leftovers: string;
};
type StoreName = keyof Schema;

/** One write in an atomic commit: a put, or a delete when `value` is absent. */
export type Op = { [S in StoreName]: { store: S; key: string; value?: Schema[S] } }[StoreName];

/** Reads inside one transaction, from `Db.view` or `Db.update`. */
export type Reader = {
  get<S extends StoreName>(store: S, key: string): Promise<Schema[S] | undefined>;
  getAll<S extends StoreName>(store: S): Promise<Schema[S][]>;
  count(store: StoreName): Promise<number>;
  /** Every record with the key it is stored under (export, import and sync need the keys). */
  entries<S extends StoreName>(store: S): Promise<Record<string, Schema[S]>>;
};

/** One step per schema version: MIGRATIONS[n] upgrades a database at version n to n + 1. Append only.
    A step adding a synced store also drops that store's `syncBase` rows: an older build may have left some. */
export type Migration = (db: IDBDatabase, tx: IDBTransaction) => void;

export const MIGRATIONS: readonly Migration[] = [
  (db) => {
    db.createObjectStore('prefs');
  },
  // Routines, the daily log, routine history and app records. New stores only, so a
  // version 1 database keeps its preferences untouched.
  (db) => {
    db.createObjectStore('routines');
    db.createObjectStore('days');
    db.createObjectStore('history');
    db.createObjectStore('meta');
  },
  // One new store each: song timings, editor songs, technique clips, riffs (behind the riffs
  // flag), account sync's last-matched copies, practice set aside when another account signs in.
  (db) => void db.createObjectStore('timings'),
  (db) => void db.createObjectStore('songs'),
  (db) => void db.createObjectStore('clips'),
  (db) => void db.createObjectStore('riffs'),
  (db) => void db.createObjectStore('syncBase'),
  (db) => void db.createObjectStore('leftovers'),
  // Imported lessons and their first readings.
  (db, tx) => {
    db.createObjectStore('lessons');
    db.createObjectStore('readings');
    const base = tx.objectStore('syncBase');
    base.getAllKeys().onsuccess = (e) => {
      const keys = (e.target as IDBRequest<IDBValidKey[]>).result;
      for (const key of keys) if (/\/(lessons|readings):/.test(String(key))) base.delete(key);
    };
  },
];

const DB_NAME = 'arpely';

function readerOf(tx: IDBTransaction): Reader {
  return {
    get: async (store, key) => (await request(tx.objectStore(store).get(key))) as never,
    getAll: async (store) => (await request(tx.objectStore(store).getAll())) as never,
    count: (store) => request(tx.objectStore(store).count()),
    entries: async (store) => {
      const os = tx.objectStore(store);
      const [keys, values] = await Promise.all([request(os.getAllKeys()), request(os.getAll())]);
      return Object.fromEntries(keys.map((k, i) => [String(k), values[i]])) as never;
    },
  };
}

export class Db {
  private readonly db: IDBDatabase;
  /** Why this connection can no longer be used, once it can't. */
  private closedAs: StorageFailure | null = null;

  constructor(db: IDBDatabase) {
    this.db = db;
    // A newer app version in another tab wants to upgrade: step aside instead of blocking it.
    // This tab's code is now older than the data, which only a reload fixes.
    db.onversionchange = () => {
      this.closedAs = 'outdated';
      db.close();
    };
    // The browser closed it: site data cleared, or the storage backend failed. A new connection may work.
    db.onclose = () => {
      this.closedAs ??= 'unavailable';
    };
  }

  /** False once the connection is closed for any reason; the owner should open a new one. */
  get open() {
    return this.closedAs === null;
  }

  async get<S extends StoreName>(store: S, key: string): Promise<Schema[S] | undefined> {
    const tx = this.transaction(store, 'readonly');
    const value = await request(tx.objectStore(store).get(key));
    return value as Schema[S] | undefined;
  }

  async put<S extends StoreName>(store: S, key: string, value: Schema[S]): Promise<void> {
    const tx = this.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    await done(tx);
    wrote([store]);
  }

  async getAll<S extends StoreName>(store: S): Promise<Schema[S][]> {
    const tx = this.transaction(store, 'readonly');
    return (await request(tx.objectStore(store).getAll())) as Schema[S][];
  }

  /**
   * Applies every op in one transaction across their stores: all land or none do. This is how a
   * delete and its undo snapshot, or an edit and the version kept before it, stay consistent.
   */
  async commit(ops: readonly Op[]): Promise<void> {
    if (ops.length === 0) return;
    const tx = this.transaction([...new Set(ops.map((o) => o.store))], 'readwrite');
    const finished = done(tx);
    try {
      apply(tx, ops);
    } catch (err) {
      undo(tx, finished);
      throw err;
    }
    await finished;
    wrote([...new Set(ops.map((o) => o.store))]);
  }

  /** Reads several stores as one consistent snapshot: no write lands between its reads. */
  async view<T>(stores: StoreName[], read: (r: Reader) => Promise<T>): Promise<T> {
    const tx = this.transaction(stores, 'readonly');
    const [value] = await Promise.all([read(readerOf(tx)), done(tx)]);
    return value;
  }

  /**
   * Reads, plans and writes in one readwrite transaction. IndexedDB runs readwrite transactions on
   * overlapping stores one at a time, across tabs too, so `plan` sees what the last writer left and
   * no other write lands before this one. `plan` may only await this transaction's reads: awaiting
   * anything else lets the transaction commit early. A throw from `plan` aborts it, writing nothing.
   */
  async update<T>(stores: StoreName[], plan: (r: Reader) => Promise<{ ops: readonly Op[]; result: T }>): Promise<T> {
    const tx = this.transaction(stores, 'readwrite');
    const finished = done(tx);
    let result: T;
    try {
      const planned = await plan(readerOf(tx));
      apply(tx, planned.ops);
      result = planned.result;
    } catch (err) {
      undo(tx, finished);
      throw err;
    }
    await finished;
    wrote(stores);
    return result;
  }

  close() {
    this.closedAs ??= 'unavailable';
    this.db.close();
  }

  private transaction(store: StoreName | StoreName[], mode: IDBTransactionMode) {
    if (this.closedAs) throw new StorageError(this.closedAs);
    try {
      return this.db.transaction(store, mode);
    } catch (err) {
      // The connection was closed under us (versionchange, or the browser cleared site data).
      throw new StorageError(failureOf(err), err);
    }
  }
}

/** Told the stores each committed write touched, on every connection: account sync uploads from here. */
export const writes = new Set<(stores: readonly StoreName[]) => void>();
const wrote = (stores: readonly StoreName[]) => writes.forEach((l) => l(stores));

/** Caches that read their records once and keep them, read again when records change from outside the
    app's own writes (account sync, a practice import). Each cache adds itself. */
export const rereads = new Set<() => void>();

/** Deletes the whole database. Only fixture mode (src/app/fixtures.ts) wipes the device like this. */
export function deleteDb(name = DB_NAME): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(new StorageError(failureOf(req.error), req.error));
    req.onblocked = () => reject(new StorageError('blocked'));
  });
}

/** Opens the database, running every migration it hasn't seen yet in one upgrade transaction. */
export function openDb(name = DB_NAME, migrations: readonly Migration[] = MIGRATIONS): Promise<Db> {
  return new Promise((resolve, reject) => {
    let blocked = false;
    let req: IDBOpenDBRequest;
    try {
      if (typeof indexedDB === 'undefined') throw new Error('IndexedDB is not available');
      req = indexedDB.open(name, migrations.length);
    } catch (err) {
      reject(new StorageError('unavailable', err));
      return;
    }
    req.onupgradeneeded = (e) => {
      const tx = req.transaction;
      // Can't happen per spec; if it does, failing the open beats running with a half-migrated schema.
      if (!tx) throw new Error('No upgrade transaction');
      for (let v = e.oldVersion; v < migrations.length; v++) migrations[v]?.(req.result, tx);
    };
    req.onblocked = () => {
      blocked = true;
      reject(new StorageError('blocked'));
    };
    req.onsuccess = () => {
      // The other tab let go after we gave up: don't leave a connection nobody owns.
      if (blocked) req.result.close();
      else resolve(new Db(req.result));
    };
    req.onerror = () => {
      // Firefox private windows reject here with InvalidStateError rather than throwing from open().
      reject(new StorageError(failureOf(req.error), req.error));
    };
  });
}

/** A failed save as a sentence the user can act on: "<subject> couldn’t be saved: <what to do>". */
export function storageSentence(err: unknown, subject = 'Your choice') {
  const failure = err instanceof StorageError ? err.failure : 'failed';
  const head = `${subject} couldn’t be saved`;
  if (failure === 'quota') return `${head}: this device is out of storage.`;
  if (failure === 'blocked') return `${head}: close other Arpely tabs and try again.`;
  if (failure === 'outdated') return `${head}: reload to use the latest version.`;
  if (failure === 'unavailable') return `${head}: this browser doesn’t allow storage here.`;
  return `${head}: ${err instanceof Error ? err.message : String(err)}`;
}
