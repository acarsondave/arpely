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
const after = (r: { updatedAt: number } | undefined) => Math.max(Date.now(), (r?.updatedAt ?? 0) + 1);

/** The record of a lesson whose song was deleted, so no computer that still offers it, on any device, brings it back. */
export const removedRecord = (l: LessonSong, record: ImportRecord | undefined): ImportRecord => ({
  ...(record ?? { id: l.id, link: `https://youtu.be/${l.lesson.id}`, place: 0 }),
  ended: 'removed',
  updatedAt: Math.max(after(record), l.updatedAt + 1),
});

/**
 * Stores what was read as a chart to check, with the reading itself, all or nothing. False when this lesson was already
 * stored or removed, here or on another device: either way the computer that offers it can let go of it. Throws
 * ReadingError when the reading is damaged.
 */
export async function storeReading(reading: unknown): Promise<boolean> {
  // Undated: nobody has touched it, so it must lose to any copy someone has, on whichever device.
  const song: LessonSong = { ...songFrom(reading, 0), draft: true };
  const isNew = await (await appDb()).update(['songs', 'lessons', 'readings'], async (r) => {
    const [record, there] = await Promise.all([r.get('lessons', song.id), r.get('songs', song.id)]);
    if (record?.ended || there) return { ops: [], result: false };
    const { id, title, by, seconds } = song.lesson;
    const ended: ImportRecord = { ...(record ?? { id: song.id, link: `https://youtu.be/${id}`, place: 0, updatedAt: 0 }), video: { id, title, by, seconds }, ended: 'stored' };
    const ops: Op[] = [
      { store: 'songs', key: song.id, value: song },
      { store: 'readings', key: song.id, value: reading },
      { store: 'lessons', key: song.id, value: ended },
    ];
    return { ops, result: true };
  });
  if (isNew) showSaved(song);
  return isNew;
}
