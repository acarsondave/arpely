import { useSyncExternalStore } from 'react';
import { libraryOwner } from '../account/deviceOwner';
import { videoIn } from '../imports/links';
import { rereads, writes, type Op } from '../store/db';
import type { ImportRecord } from '../store/lessonSong';
import { appDb } from '../store/prefs';
import { after, allImports } from './imports';
import { isDraft } from './lessonChart';
import { savedSongs, showSaved, showSongs } from './savedSongs';

/* The lessons someone asked to import, as every screen shows them, and what a person can do to the list. */

type List = ReadonlyMap<string, ImportRecord>;
let list: List | null = null;
let unread = false;
const listeners = new Set<() => void>();

async function read() {
  const next = await allImports();
  unread = false;
  if (list && JSON.stringify([...next]) === JSON.stringify([...list])) return;
  list = next;
  listeners.forEach((l) => l());
}
/** The page stays on what it last read. */
const refresh = () =>
  void read().catch((err: unknown) => {
    console.error('Imports: the list could not be read', err);
    unread = !list;
    listeners.forEach((l) => l());
  });
writes.add((stores) => list && stores.includes('lessons') && refresh());
rereads.add(() => list && refresh());

/** Another open tab may be the one that stores a finished lesson: without this, its row would leave this tab and its chart not appear. */
const tabs = typeof document !== 'undefined' && typeof BroadcastChannel === 'function' ? new BroadcastChannel('arpely.imports') : null;
if (tabs) tabs.onmessage = () => rereads.forEach((r) => r());
writes.add((stores) => stores.includes('lessons') && tabs?.postMessage(null));

const subscribe = (l: () => void) => {
  listeners.add(l);
  // Read again on every visit: another tab may have added to it.
  refresh();
  return () => void listeners.delete(l);
};
/** Null until first read. */
export const useImports = () => useSyncExternalStore(subscribe, () => list);
/** Whether there is no list because this browser couldn't read it. */
export const useUnreadImports = () => useSyncExternalStore(subscribe, () => unread);

export type NewLesson = Pick<ImportRecord, 'link' | 'video'>;
/** Adds lessons to the end of the line, in this order. Returns their ids. */
export async function addImports(lessons: readonly NewLesson[]): Promise<string[]> {
  let end = Math.max(0, ...[...(await allImports()).values()].map((r) => r.place));
  const added = lessons.map((l): ImportRecord => ({ ...l, id: `my-${crypto.randomUUID()}`, place: ++end, updatedAt: Date.now() }));
  await (await appDb()).commit(added.map((r) => ({ store: 'lessons', key: r.id, value: r })));
  await read();
  return added.map((r) => r.id);
}

/** Names a lesson from what YouTube says of it, for as long as no computer has looked it up. Nobody did this, so it isn't dated. */
export async function nameImport(id: string, video: NonNullable<ImportRecord['video']>): Promise<void> {
  await (await appDb()).update(['lessons'], async (r) => {
    const now = await r.get('lessons', id);
    return { ops: now && !now.video ? [{ store: 'lessons', key: id, value: { ...now, video } }] : [], result: undefined };
  });
}

const videoOfRecord = (r: ImportRecord) => r.video?.id ?? videoIn(r.link);

/**
 * Takes a lesson off the list, with its chart if it had become one. Returns the way back, which puts back that one lesson
 * and touches nothing done since. Null when it was gone already.
 * The way back gives the id of the lesson that is there now: another one if its link was added again meanwhile.
 */
export async function removeImport(id: string): Promise<(() => Promise<string | null>) | null> {
  const db = await appDb();
  const { me } = libraryOwner();
  const was = await db.update(['lessons', 'songs', 'readings'], async (r) => {
    const [kept, song, reading] = await Promise.all([r.get('lessons', id), r.get('songs', id), r.get('readings', id)]);
    const chart = song && isDraft(song) ? song : undefined;
    // A chart can get here before its record does.
    const record: ImportRecord | undefined = kept ?? (chart && { id, link: `https://youtu.be/${chart.lesson.id}`, place: 0, ended: 'stored', updatedAt: 0 });
    // Saved meanwhile on another device: it is a song now, and songs are deleted from their own page.
    if (!record || record.ended === 'removed' || (song && !chart)) return { ops: [], result: null };
    const gone: ImportRecord = { ...record, ended: 'removed', updatedAt: Math.max(after(record), after(chart)) };
    // The same lesson can be in the list twice, from two devices. That one was not added again.
    const beside = new Set([...(await r.getAll('lessons')).filter((x) => !x.ended), ...(await r.getAll('songs'))].map((x) => x.id));
    return { ops: [{ store: 'lessons', key: id, value: gone }, ...(chart ? ([{ store: 'songs', key: id }, { store: 'readings', key: id }] satisfies Op[]) : [])], result: { record, chart, reading, beside } };
  });
  if (!was) return null;
  const { record, chart, reading, beside } = was;
  if (chart) {
    const left = new Map(savedSongs());
    left.delete(id);
    showSongs(left);
  }
  const video = videoOfRecord(record);
  return async () => {
    const back = chart && { ...chart, updatedAt: after(chart) };
    const restored = await (await appDb()).update(['lessons', 'songs', 'readings'], async (r): Promise<{ ops: Op[]; result: { id: string | null; chart?: typeof chart } }> => {
      const [now, there, all, songs] = await Promise.all([r.get('lessons', id), r.get('songs', id), r.getAll('lessons'), r.getAll('songs')]);
      // Someone else signed in here since: this is not their lesson.
      if (libraryOwner().me !== me) return { ops: [], result: { id: null } };
      // Its link was added again meanwhile, and that one stands. A chart comes back beside it: someone may have worked on it.
      const since = (x: { id: string }) => x.id !== id && !beside.has(x.id);
      const again = !back && video ? (songs.find((s) => since(s) && 'lesson' in s && s.lesson.id === video) ?? all.find((x) => since(x) && !x.ended && videoOfRecord(x) === video)) : undefined;
      if (again) return { ops: [], result: { id: again.id } };
      const ops: Op[] = [{ store: 'lessons', key: id, value: { ...record, updatedAt: after(now) } }];
      // Saved on another device since: that song stands.
      if (there || !back) return { ops, result: { id } };
      ops.push({ store: 'songs', key: id, value: back });
      if (reading !== undefined) ops.push({ store: 'readings', key: id, value: reading });
      return { ops, result: { id, chart: back } };
    });
    if (restored.chart) showSaved(restored.chart);
    return restored.id;
  };
}

/** Puts these lessons in this order, in the places they already hold among the others. */
export async function orderImports(ids: readonly string[]): Promise<void> {
  await (await appDb()).update(['lessons'], async (r) => {
    const line = (await Promise.all(ids.map((id) => r.get('lessons', id)))).filter((x) => !!x);
    let last = -Infinity;
    // Two devices can have given out the same place.
    const places = line.map((x) => x.place).sort((a, b) => a - b).map((p) => (last = p > last ? p : last + 1e-3));
    const ops = line.flatMap((x, i): Op[] => (x.place === places[i] ? [] : [{ store: 'lessons', key: x.id, value: { ...x, place: places[i] ?? x.place, updatedAt: after(x) } }]));
    return { ops, result: undefined };
  });
}
