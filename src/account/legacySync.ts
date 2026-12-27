/* Bringing Daily Fret practice into an Arpely account: the first move on sign-in, then a
   catch-up on each start and return, for good: the old site stays up. legacy.ts converts; this reads
   the old document (never writes it) and merges into this device, and sync uploads the result. */
import type { Firestore } from 'firebase/firestore';
import type { Db, Op, Reader } from '../store/db';
import { KNOWN_CHORDS } from '../store/chords';
import type { Meta } from '../store/model';
import { catchUp } from './legacyCatchUp';
import { cursorOf, NOTHING_SEEN, sawNothing } from './legacyCursor';
import { mergeCursor, rewound, upToDate } from './legacySeen';
import { scoreRepairs } from './legacyScores';
import { lostStrums, strumRepairs } from './legacyStrums';
import { fromLegacy, type LegacyReport } from './legacy';
import { recordIn, type RemoteDoc } from './upload';
import { importPractice, validRecord, type PracticeFile, type SyncedStore } from './practiceFile';

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
type Pattern = { name: string; strum: string };
/** The saved patterns that can be read: an imported file can hold anything. */
const patternsIn = (prefs: Record<string, unknown>) => (Array.isArray(prefs.strumPatterns) ? (prefs.strumPatterns as (Partial<Pattern> | null)[]) : []).filter((p): p is Pattern => typeof p?.name === 'string' && typeof p.strum === 'string');
/** The cursor's document in the account's records. */
const CURSOR = 'meta:legacy';
/** Whether an account record shows the account has moved. A cursor that saw nothing doesn't: catching up leaves
    one where there was no Daily Fret practice yet. */
const showsMoved = (id: string, value: string) => id !== CURSOR || !sawNothing(recordIn({ store: 'meta', key: 'legacy', value }) as Meta['legacy'] | undefined);

/** What this conversion leaves nothing of to repair. */
const REPAIRED = { strums: true, scores: true } as const;
/** The cursor once the archive was searched and `ops` are written, naming the strums it didn't have: they aren't looked for again. */
const searched = (file: PracticeFile, cursor: Meta['legacy'], routines: Record<string, unknown>, ops: Op[]): Op => {
  const after = Object.fromEntries(ops.flatMap((o) => (o.store === 'routines' && 'value' in o ? [[o.key, o.value]] : [])));
  const bare = lostStrums(file, cursor, { ...routines, ...after });
  return { store: 'meta', key: 'legacy', value: { ...cursor, ...REPAIRED, ...(bare.length && { bare }) } } as Op;
};

/**
 * On sign-in, before sync starts: an account with Arpely records has already moved (or never had Daily
 * Fret practice), so this does nothing. Otherwise the old document, if any, is merged into this device.
 * Asks the server, not the cache: offline it throws, and the sync start retries rather than skipping.
 */
export async function migrateLegacy(fs: Firestore, uid: string, db: () => Promise<Db>): Promise<LegacyReport | null> {
  const f = await import('firebase/firestore');
  const d = await db();
  // This device already matched the account's records: it has moved before. No network needed.
  const seen = await d.view(['syncBase'], async (r) => Object.entries(await r.entries('syncBase')).some(([k, v]) => k.startsWith(`${uid}/`) && showsMoved(k.slice(uid.length + 1), v)));
  if (seen) return null;
  const mine = await f.getDocsFromServer(f.query(f.collection(fs, 'users', uid, 'records'), f.limit(2)));
  if (mine.docs.some((r) => showsMoved(r.id, (r.data() as RemoteDoc).value))) return null;
  const old = await f.getDocFromServer(f.doc(fs, 'users', uid));
  if (!old.exists()) return null;
  const archive = await f.getDocsFromServer(f.collection(fs, 'users', uid, 'routineArchive'));
  const { file, report } = fromLegacy(old.data(), archive.docs.map((d) => ({ id: d.id, data: d.data() })));
  const here = await d.view(['meta', 'prefs'], async (r) => ({ meta: await r.entries('meta'), prefs: await r.entries('prefs') }));
  // Patterns carry no timestamp, so the import would keep this device's list whole: merge by name instead.
  const own = patternsIn(here.prefs);
  const theirs = (file.stores.prefs?.strumPatterns ?? []) as Pattern[];
  if (theirs.length) file.stores.prefs = { strumPatterns: [...own, ...theirs.filter((p) => !own.some((o) => o.name.toLowerCase() === p.name.toLowerCase()))] };
  accepted(file);
  file.stores.meta = { ...file.stores.meta, legacy: { ...cursorOf(file, num(old.data().updatedAt) ?? 0), ...REPAIRED } };
  await importPractice(d, file);
  // The import keeps this device's prefs whole (they carry no timestamp): write the merged list after it.
  const merged = file.stores.prefs?.strumPatterns;
  if (merged && own.length) await d.update(['prefs'], async () => ({ ops: [{ store: 'prefs', key: 'strumPatterns', value: merged } as Op], result: undefined }));
  // Nor does it replace a cursor held here, but one that saw nothing says less than this move.
  if (sawNothing(here.meta.legacy as Meta['legacy'] | undefined)) await d.update(['meta'], async () => ({ ops: [{ store: 'meta', key: 'legacy', value: file.stores.meta?.legacy } as Op], result: undefined }));
  // A device still on Arpely's first-run setup takes the account's plan; one set up (or skipped) keeps its own.
  const status = (here.meta.onboarding as { status?: string } | undefined)?.status;
  if (status === undefined || status === 'open') {
    const meta = { ...file.stores.meta };
    const mineChords = Array.isArray(here.meta.knownChords) ? (here.meta.knownChords as string[]) : [];
    if (meta.knownChords || mineChords.length) meta.knownChords = KNOWN_CHORDS.filter((c) => mineChords.includes(c) || (meta.knownChords as string[] | undefined)?.includes(c));
    await d.update(['meta'], async () => ({ ops: Object.entries(meta).map(([key, value]) => ({ store: 'meta', key, value }) as Op), result: undefined }));
  }
  return report;
}

/** Only records the import and sync accept go in, whatever the old document held. */
function accepted(file: PracticeFile) {
  const ok = (store: string, key: string, v: unknown) => {
    if (validRecord(store as SyncedStore, key, v)) return true;
    console.error('Account: left out a Daily Fret record that failed validation', store, key);
    return false;
  };
  const stores = Object.entries(file.stores).map(([store, records]) => [store, Object.fromEntries(Object.entries(records ?? {}).filter(([key, v]) => ok(store, key, v)))]);
  file.stores = Object.fromEntries(stores) as PracticeFile['stores'];
}

/**
 * Brings across what was practised on the old site since the last time. Stops after one read when the
 * old document holds nothing new (upToDate). Null: this account has no old document, which the cursor then
 * says, so practice there from later today isn't taken for days already moved. Throws on a failed read; the
 * next start or return tries again.
 */
export async function catchUpLegacy(fs: Firestore, uid: string, db: () => Promise<Db>, live: () => boolean): Promise<{ marks: number; changed: number } | null> {
  const f = await import('firebase/firestore');
  const d = await db();
  const old = await f.getDocFromServer(f.doc(fs, 'users', uid));
  if (!old.exists()) {
    await d.update(['meta'], async (r) => ({ ops: !(await r.entries('meta')).legacy && live() ? [{ store: 'meta', key: 'legacy', value: NOTHING_SEEN } as Op] : [], result: undefined }));
    return null;
  }
  const at = num(old.data().updatedAt) ?? 0;
  const before = await d.view(['meta'], async (r) => (await r.entries('meta')).legacy as Meta['legacy'] | undefined);
  /** The old document with the versions it archived, a deleted routine's among them. */
  const whole = async () => {
    const archive = await f.getDocsFromServer(f.collection(fs, 'users', uid, 'routineArchive'));
    return fromLegacy(old.data(), archive.docs.map((a) => ({ id: a.id, data: a.data() }))).file;
  };
  const now = fromLegacy(old.data(), []).file;
  if (before && upToDate(rewound(before), at, now)) {
    // A routine deleted over there since is only in the archive, which is read for its strums once, and again when one
    // has lost them. Scores are looked for once, so one cleared here stays cleared.
    const once = !before.strums || !before.scores;
    const search = once || (await d.view(['routines'], async (r) => lostStrums(now, before, await r.entries('routines')))).some((t) => !before.bare?.includes(t));
    const from = search ? await whole() : now;
    const repairs = async (r: Pick<Reader, 'entries'>) =>
      strumRepairs(from, { routines: await r.entries('routines'), history: await r.entries('history') }, patternsIn(await r.entries('prefs')));
    // Most starts have nothing to repair, and those must not open a write.
    if (!search && (await d.view(['routines', 'history', 'prefs'], repairs)).length === 0) return { marks: 0, changed: 0 };
    const changed = await d.update(['days', 'routines', 'history', 'prefs', 'meta'], async (r) => {
      const cursor = (await r.entries('meta')).legacy as Meta['legacy'] | undefined;
      if (!live() || !cursor) return { ops: [], result: 0 };
      const ops = [...(await repairs(r)), ...(cursor.scores ? [] : scoreRepairs(from, await r.entries('days')))];
      return { ops: search ? [...ops, searched(from, cursor, await r.entries('routines'), ops)] : ops, result: ops.length };
    });
    return { marks: 0, changed };
  }
  // On a return, sync may not have delivered yet what another device brought across and the person cleared
  // there. The account's own cursor names those days and routines.
  const shared = await f.getDocFromServer(f.doc(fs, 'users', uid, 'records', CURSOR));
  const theirs = shared.exists() ? (recordIn(shared.data() as RemoteDoc) as Meta['legacy'] | undefined) : undefined;
  const file = await whole();
  accepted(file);
  return d.update(['days', 'routines', 'history', 'meta', 'prefs'], async (r) => {
    const mine = (await r.entries('meta')).legacy as Meta['legacy'] | undefined;
    const one = mine ?? theirs;
    const cursor = mine && theirs ? mergeCursor(mine, theirs) : one && rewound(one);
    // A replaced start (signed out, another account in) must not write into the new account's store, and
    // another tab may have caught up meanwhile.
    if (!live() || upToDate(cursor, at, file)) return { ops: [], result: { marks: 0, changed: 0 } };
    const here = { routines: await r.entries('routines'), history: await r.entries('history'), days: await r.entries('days') };
    const out = catchUp(file, here, cursor, at);
    // The scores go on the days as the catch-up leaves them: a later write of the same day replaces the whole of it.
    const days = { ...here.days, ...Object.fromEntries(out.ops.flatMap((o) => (o.store === 'days' && 'value' in o ? [[o.key, o.value]] : []))) };
    const repaired = [...strumRepairs(file, here, patternsIn(await r.entries('prefs'))), ...(cursor?.scores ? [] : scoreRepairs(file, days))];
    return { ops: [...out.ops, ...repaired, searched(file, out.cursor, here.routines, [...out.ops, ...repaired])], result: { marks: out.marks, changed: out.ops.length + repaired.length } };
  });
}
