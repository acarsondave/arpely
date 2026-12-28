/* How one record held on two sides becomes one: what a file import and account sync both merge by. */
import { mergeRecall } from '../drills/recall';
import { mergeLogs, type EarLog } from '../ear/path';
import type { Prefs, SavedSong, UserRiff } from '../store/db';
import { isEarKey } from '../store/earLog';
import type { ImportRecord } from '../store/lessonSong';
import type { DayLog, Meta } from '../store/model';
import { isDraft } from '../plan/lessonChart';
import type { TempoPrefs } from '../store/tempoPrefs';
import { mergeCursor } from './legacySeen';
import { mergeDay } from './mergeDay';
import { mergeRiff } from './mergeRiff';
import { mergeTempo } from './mergeTempo';
import type { SyncedStore as Store } from './practiceFile';

const stamp = (v: unknown) => (v && typeof v === 'object' && 'updatedAt' in v && typeof v.updatedAt === 'number' ? v.updatedAt : null);

/** When each side last changed a pref; undefined where a side never timed it. */
export type EditTimes = { mine?: number; theirs?: number };
export const timesOf = (key: string, mine: Record<string, unknown>, theirs: Record<string, unknown>): EditTimes => {
  const at = (side: Record<string, unknown>) => (side.edited as Prefs['edited'] | undefined)?.[key];
  return { mine: at(mine), theirs: at(theirs) };
};

/** The later time of each pref, keys sorted so two devices settle on one text. */
function mergeEdited(mine: Prefs['edited'], theirs: Prefs['edited']): Prefs['edited'] {
  const merged = Object.fromEntries([...new Set([...Object.keys(mine), ...Object.keys(theirs)])].sort().map((k) => [k, Math.max(mine[k] ?? 0, theirs[k] ?? 0)]));
  return JSON.stringify(merged) === JSON.stringify(mine) ? mine : merged;
}

/** The newer edit, but one that was looked over and saved beats a chart still being checked, whatever its date. */
function mergeSong(mine: SavedSong, theirs: SavedSong): SavedSong {
  if (isDraft(mine) !== isDraft(theirs)) return isDraft(mine) ? theirs : mine;
  return theirs.updatedAt > mine.updatedAt ? theirs : mine;
}

/** What a person last did with it, and what a computer last said of it, each the newer of the two. A stored lesson stays stored unless someone removed it after. */
function mergeImport(mine: ImportRecord, theirs: ImportRecord): ImportRecord {
  const did = theirs.updatedAt > mine.updatedAt ? theirs : mine;
  const said = (theirs.last?.at ?? 0) > (mine.last?.at ?? 0) ? theirs : mine;
  const stored = !did.ended && [mine, theirs].some((r) => r.ended === 'stored');
  const video = did.video ?? mine.video ?? theirs.video;
  if (did === said && !stored && video === did.video) return did;
  return { ...did, ...(video ? { video } : {}), ...(stored ? { ended: 'stored' as const } : {}), ...(said.last ? { last: said.last } : {}) };
}

/**
 * One record held both here and elsewhere, both changed since they last matched. A day merges its marks
 * (mergeDay), a riff its notes and its practice (mergeRiff), and tempo runs, the ear training log and the Daily Fret cursor join. A record with `updatedAt`, or a pref with its time in `when`, keeps the newer edit; a side with no time is older than one with. With no time on either (app state, records from
 * before edits were timed) a file or a first sign-in keeps this device's value, and a `live` change made on
 * another device wins. Returns `mine` itself when nothing changes.
 */
export function mergeRecord(store: Store, mine: unknown, theirs: unknown, live: boolean, key = '', when?: EditTimes): unknown {
  if (store === 'prefs' && key === 'edited') return mergeEdited(mine as Prefs['edited'], theirs as Prefs['edited']);
  if (store === 'prefs' && key === 'tempo') return mergeTempo(mine as TempoPrefs['tempo'], theirs as TempoPrefs['tempo']);
  if (store === 'days') return mergeDay(mine as DayLog, theirs as DayLog);
  if (store === 'riffs' && mine && theirs) return mergeRiff(mine as UserRiff, theirs as UserRiff);
  if (store === 'songs' && mine && theirs) return mergeSong(mine as SavedSong, theirs as SavedSong);
  if (store === 'lessons' && mine && theirs) return mergeImport(mine as ImportRecord, theirs as ImportRecord);
  if (store === 'meta' && isEarKey(key)) return mergeLogs(mine as EarLog, theirs);
  if (store === 'meta' && key === 'circle') return mergeRecall(mine, theirs);
  if (store === 'meta' && key === 'legacy') return mergeCursor(mine as Meta['legacy'], theirs as Meta['legacy']);
  const a = when?.mine ?? stamp(mine);
  const b = when?.theirs ?? stamp(theirs);
  if (a !== null || b !== null) return (b ?? 0) > (a ?? 0) ? theirs : mine;
  return live ? theirs : mine;
}

/**
 * What a record becomes when the account's copy (`theirs`) arrives; `was` is the JSON both last matched at,
 * and undefined is a side without the record. Unchanged on one side since then takes the other side as is,
 * deleted or not. A day changed on both merges against `was`, so what either cleared stays cleared. Any
 * other record deleted on one side and changed on the other is kept, except a chart nobody saved: thrown away is thrown
 * away. A routine whose only change is the strum repair (legacyStrums.ts) counts as unchanged. A version from before charts were checked can upload its chart over the song saved from it, so that one is never taken as is.
 */
export function mergeSince(store: Store, mine: unknown, theirs: unknown, was: string | undefined, live: boolean, key = '', when?: EditTimes): unknown {
  if (was !== undefined && JSON.stringify(theirs) === was) return mine;
  const reopened = store === 'songs' && !!mine && !!theirs && !isDraft(mine as SavedSong) && isDraft(theirs as SavedSong);
  if (mine !== undefined && !reopened && JSON.stringify(mine) === was) return theirs;
  // The repair moves the stamp by a millisecond, and an edit sets it to the time it was made.
  const repaired = (v: unknown) => store === 'routines' && was !== undefined && stamp(v) !== null && stamp(v) === (stamp(JSON.parse(was)) ?? NaN) + 1;
  if (repaired(mine)) return theirs;
  if (repaired(theirs)) return mine;
  if (store === 'days') return mergeDay(mine as DayLog | undefined, theirs as DayLog | undefined, was === undefined ? undefined : (JSON.parse(was) as DayLog));
  if (mine === undefined || theirs === undefined) {
    const left = mine ?? theirs;
    return store === 'songs' && was !== undefined && !!left && isDraft(left as SavedSong) ? undefined : left;
  }
  return mergeRecord(store, mine, theirs, live, key, when);
}
