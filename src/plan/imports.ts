import type { Op } from '../store/db';
import type { ImportRecord, LessonSong } from '../store/lessonSong';
import { appDb } from '../store/prefs';
import { songFrom } from './reading';
import { showSaved } from './savedSongs';

/*
 * What becomes of an imported lesson on this device. The helper only offers what it read; the library here decides,
 * and remembers, so the same lesson offered twice is one song and one thrown away stays away.
 */

/** Later than whatever it follows, even if that device's clock runs ahead. */
export const after = (r: { updatedAt: number } | undefined) => Math.max(Date.now(), (r?.updatedAt ?? 0) + 1);

/** The record of a lesson whose song was deleted, so no computer that still offers it, on any device, brings it back. */
export const removedRecord = (l: LessonSong, record: ImportRecord | undefined): ImportRecord => ({
  ...(record ?? { id: l.id, link: `https://youtu.be/${l.lesson.id}`, place: 0 }),
  ended: 'removed',
  updatedAt: Math.max(after(record), l.updatedAt + 1),
});

/**
 * Stores what was read as a chart to check, with the reading itself, all or nothing. False when this lesson was already
 * stored or removed, here or on another device: either way the computer that offers it can let go of it. Null when the
 * library is no longer `ours`: another account signed in here since the reading was asked for. Throws ReadingError when
 * the reading is damaged.
 */
export async function storeReading(reading: unknown, ours = () => true): Promise<boolean | null> {
  // Undated: nobody has touched it, so it must lose to any copy someone has, on whichever device.
  const song: LessonSong = { ...songFrom(reading, 0), draft: true };
  const isNew = await (await appDb()).update(['songs', 'lessons', 'readings'], async (r) => {
    const [record, there] = await Promise.all([r.get('lessons', song.id), r.get('songs', song.id)]);
    // Asked after the reads: a sign-in that cleared the library just before them has named its owner by now.
    if (!ours()) return { ops: [], result: null };
    if (record?.ended) return { ops: [], result: false };
    const { id, title, by, seconds } = song.lesson;
    const ended: ImportRecord = { ...(record ?? { id: song.id, link: `https://youtu.be/${id}`, place: 0, updatedAt: 0 }), video: { id, title, by, seconds }, ended: 'stored' };
    const done: Op = { store: 'lessons', key: song.id, value: ended };
    if (there) return { ops: [done], result: false };
    return { ops: [{ store: 'songs', key: song.id, value: song }, { store: 'readings', key: song.id, value: reading }, done], result: true };
  });
  if (isNew) showSaved(song);
  return isNew;
}

export const allImports = async (): Promise<ReadonlyMap<string, ImportRecord>> => new Map((await (await appDb()).getAll('lessons')).map((r) => [r.id, r]));

/** Keeps what a computer says about its lessons, unless the library is no longer `ours`. Anything a person did meanwhile stands. */
export async function noteProgress(news: readonly ImportRecord[], ours = () => true): Promise<void> {
  if (!news.length) return;
  await (await appDb()).update(['lessons'], async (r) => {
    const now = await Promise.all(news.map((n) => r.get('lessons', n.id)));
    if (!ours()) return { ops: [], result: undefined };
    const ops = news.flatMap((n, i): Op[] => {
      const mine = now[i];
      if ((mine?.last?.at ?? 0) >= (n.last?.at ?? 0)) return [];
      return [{ store: 'lessons', key: n.id, value: mine ? { ...mine, ...(n.video ? { video: n.video } : {}), ...(n.last ? { last: n.last } : {}) } : n }];
    });
    return { ops, result: undefined };
  });
}
