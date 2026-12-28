/* Export and import practice as JSON (Settings → Account → Your data). Works signed out: the file is the
   way to move practice between devices without an account, and a copy the person holds themselves. */
import type { Db, Op, Prefs } from '../store/db';
import { isEarKey } from '../store/earLog';
import type { Meta } from '../store/model';
import { DEVICE_PREFS } from '../store/prefs';
import { mergeRecord, timesOf } from './mergeRecord';

/** What the file and the account carry: every store but clips, whose videos stay on the device that filmed them. */
export const STORES = ['prefs', 'routines', 'days', 'history', 'meta', 'timings', 'songs', 'riffs', 'lessons', 'readings'] as const;
export type SyncedStore = (typeof STORES)[number];
type Store = SyncedStore;

/** Records that describe this device, not the practice: the mic and camera picked here, this device's
    reminder (its notifications are per device), the one-time mic tip, whether ear training uses the mic here, and an undo that lasts 8 seconds. */
const DEVICE_ONLY: Partial<Record<Store, readonly string[]>> = {
  prefs: DEVICE_PREFS,
  meta: ['undo'],
};
export const carried = (store: Store, key: string) => !DEVICE_ONLY[store]?.includes(key);

/* What each store's records must look like before they're written where the screens read them as typed
   records: a hand-edited file or an account doc from a broken client must not crash every launch. */
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown) => typeof v === 'string';
const list = Array.isArray;
type Check = (v: unknown) => boolean;
const MATCHING: Check = (v) => v === 'standard' || v === 'strict';
/* Keyed by the types' own keys, so a pref or meta record added there can't miss its check here unnoticed. */
const PREF: Partial<Record<string, Check>> = {
  edited: (v) => isObj(v) && Object.values(v).every(num),
  capo: num, guitar: (v) => v === 'acoustic' || v === 'nylon' || v === 'electric', coachVoice: (v) => typeof v === 'boolean', songSound: (v) => typeof v === 'boolean', coachVoiceId: str, matching: MATCHING, tuning: str, refHz: num,
  tunerPrecise: (v) => typeof v === 'boolean', tunerHeadstock: str, earConfig: isObj, scalesConfig: isObj, spiderConfig: isObj, liftedModule: num, strumPatterns: list,
  filmSchedule: isObj, filmSkipped: str,
  tempo: (v) => isObj(v) && Object.values(v).every((runs) => list(runs) && runs.every((r) => isObj(r) && num(r.bpm) && num(r.at) && typeof r.manual === 'boolean' && ['clean', 'miss', 'none'].includes(r.outcome as string) && (r.score === undefined || num(r.score)))),
  metronome: (v) => isObj(v) && Object.values(v).every((on) => typeof on === 'boolean'),
  tuneCheck: (v) => isObj(v) && num(v.at) && str(v.tuning) && (v.refHz === undefined || num(v.refHz)) && list(v.cents) && v.cents.length === 6 && v.cents.every((c) => c === null || num(c)),
} satisfies Record<Exclude<keyof Prefs, (typeof DEVICE_PREFS)[number]>, Check>;
const META: Partial<Record<string, Check>> = {
  active: str, onboarding: isObj, quick: isObj, quickMinutes: num, nudgeDismissed: str, footageTakes: num,
  knownChords: list, jotterOffered: str, film: (v) => v === 'on' || v === 'off', finder: isObj, playback: isObj, quiz: isObj, circle: isObj,
  legacy: (v) => isObj(v) && num(v.at) && str(v.day) && list(v.ids) && v.ids.every(str) && (v.note === undefined || typeof v.note === 'boolean') && [v.days, v.routines, v.bare].every((l) => l === undefined || (list(l) && l.every(str))),
} satisfies Record<Exclude<keyof Meta, 'undo'>, Check>;
/** A score's reps are drawn letter by letter, so they must be letters, one a counted rep. */
const graded: Check = (s) => !isObj(s) || ((s.reps === undefined || (str(s.reps) && /^[cp]+$/.test(s.reps as string) && (s.reps as string).length === s.value)) && (s.matching === undefined || MATCHING(s.matching)) && (s.topClean === undefined || num(s.topClean)));

export function validRecord(store: Store, key: string, v: unknown): boolean {
  switch (store) {
    case 'prefs':
      return PREF[key]?.(v) ?? false;
    case 'meta':
      return isEarKey(key) ? isObj(v) && Object.values(v).every(isObj) : (META[key]?.(v) ?? false);
    case 'days':
      return isObj(v) && v.date === key && /^\d{4}-\d\d-\d\d$/.test(key) && isObj(v.marks) && Object.values(v.marks).every((m) => isObj(m) && num(m.at) && graded(m.score)) && (v.note === undefined || str(v.note));
    case 'routines':
      return isObj(v) && v.id === key && str(v.name) && list(v.tasks) && list(v.chords) && num(v.updatedAt);
    case 'history':
      return isObj(v) && v.id === key && isObj(v.routine) && list(v.routine.tasks) && num(v.at);
    case 'timings':
      return isObj(v) && str(v.songId) && list(v.at) && (v.updatedAt === undefined || num(v.updatedAt));
    case 'songs':
      return isObj(v) && v.id === key && str(v.title) && list(v.sections) && num(v.updatedAt);
    case 'riffs':
      return isObj(v) && v.id === key && str(v.name) && list(v.notes) && num(v.updatedAt);
    case 'lessons':
      return (
        isObj(v) && v.id === key && str(v.link) && num(v.place) && num(v.updatedAt) && (v.ended === undefined || str(v.ended)) &&
        (v.video === undefined || (isObj(v.video) && str(v.video.id) && str(v.video.title) && str(v.video.by) && (v.video.seconds === null || num(v.video.seconds)))) &&
        (v.last === undefined || (isObj(v.last) && str(v.last.state) && num(v.last.at) && isObj(v.last.computer) && str(v.last.computer.id) && str(v.last.computer.name)))
      );
    case 'readings':
      return isObj(v) && v.id === key && num(v.reading);
  }
}

const KIND = 'arpely-practice';
/** 2 added the imports. */
const VERSION = 2;

export type PracticeFile = {
  kind: typeof KIND;
  version: number;
  exportedAt: string;
  /** Each store as key → record, the keys IndexedDB holds them under. */
  stores: Partial<Record<Store, Record<string, unknown>>>;
};

/** Reads every exported store in one transaction, so the file is one consistent moment. */
export async function exportPractice(db: Db, now = new Date()): Promise<PracticeFile> {
  const stores: PracticeFile['stores'] = {};
  await db.view([...STORES], async (r) => {
    for (const s of STORES) stores[s] = Object.fromEntries(Object.entries(await r.entries(s)).filter(([k]) => carried(s, k)));
  });
  return fileOf(stores, now);
}
/** The stores version 2 added. A file with nothing in them is still a version 1 file, so an older app can read it. */
const ADDED: readonly string[] = ['lessons', 'readings'] satisfies Store[];
export function fileOf(all: PracticeFile['stores'], now: Date): PracticeFile {
  const stores = Object.fromEntries(Object.entries(all).filter(([s, records]) => !ADDED.includes(s) || Object.keys(records).length > 0));
  return { kind: KIND, version: ADDED.some((s) => s in stores) ? VERSION : 1, exportedAt: now.toISOString(), stores };
}

/** Days with anything logged: the count the Export row confirms with. */
export const daysIn = (f: PracticeFile) => Object.keys(f.stores.days ?? {}).length;

/** Hands the file to the browser as a download. Its name carries the date, so a folder of exports sorts by when. */
export function downloadPractice(f: PracticeFile) {
  download(JSON.stringify(f), `arpely-practice-${f.exportedAt.slice(0, 10)}.json`);
}

/** Hands a JSON file to the browser in the Safari-safe way. */
function download(json: string, name: string) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // The click has handed the file over; revoking on the next task keeps Safari from losing it.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Offers the file to the share sheet where the browser can share files (iOS: Save to Files, Mail, AirDrop),
 * otherwise downloads it. 'cancelled' is the person closing the sheet. A share refused for any other
 * reason (the tap's activation spent on a slow read) still gets the file out as a download.
 */
export async function shareOrDownload(json: string, name: string): Promise<'shared' | 'cancelled' | 'downloaded'> {
  const file = new File([json], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      console.warn('Share failed, downloading instead', err);
    }
  }
  download(json, name);
  return 'downloaded';
}

export class ImportError extends Error {}

/** Checks a file is ours and from a version this app can read, before anything is written. */
export function parsePractice(text: string): PracticeFile {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (err) {
    throw new ImportError('That file isn’t an Arpely export', { cause: err });
  }
  const f = v as Partial<PracticeFile> | null;
  if (!f || typeof f !== 'object' || f.kind !== KIND || typeof f.stores !== 'object' || !f.stores) throw new ImportError('That file isn’t an Arpely export');
  if (typeof f.version !== 'number' || f.version > VERSION) throw new ImportError('That file is from a newer Arpely. Update the app first');
  for (const [s, records] of Object.entries(f.stores)) {
    if (!(STORES as readonly string[]).includes(s) || !isObj(records)) throw new ImportError('That file is damaged');
    for (const [key, v] of Object.entries(records)) {
      if (carried(s as Store, key) && !validRecord(s as Store, key, v)) throw new ImportError('That file is damaged');
    }
  }
  return f as PracticeFile;
}

/** Adds a file's practice to this device in one atomic write. Nothing here is deleted. A record in both
 * keeps the newer edit where either side carries a time; a day merges its marks, so practice logged on
 * either side survives, and tempo runs join. App records already set here win, the Daily Fret cursor too: they describe this device. Counts new days (`added`) and every record written (`changed`). */
export function importPractice(db: Db, f: PracticeFile): Promise<{ added: number; changed: number }> {
  return db.update([...STORES], async (r) => {
    const ops: Op[] = [];
    let added = 0;
    for (const s of STORES) {
      const incoming = f.stores[s];
      if (!incoming) continue;
      const here = await r.entries(s);
      for (const [key, value] of Object.entries(incoming)) {
        if (!carried(s, key) || (s === 'meta' && key === 'legacy' && here[key])) continue;
        const mine = here[key];
        const next = mine === undefined ? value : mergeRecord(s, mine, value, false, key, s === 'prefs' ? timesOf(key, here, incoming) : undefined);
        if (next === mine) continue;
        if (s === 'days' && mine === undefined) added++;
        ops.push({ store: s, key, value: next } as Op);
      }
    }
    return { ops, result: { added, changed: ops.length } };
  });
}
