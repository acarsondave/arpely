import { removedRecord } from '../plan/imports';
import type { Op, Reader, SavedSong } from '../store/db';
import { appDb } from '../store/prefs';
import { isLesson } from '../plan/lessonChart';
import { readable, savedSongs, showSongs, showUnread, toSong } from '../plan/savedSongs';
import { songById } from '../plan/songs';
import { sameEdit } from './sameEdit';
import { editedKey, forgetTiming, showTiming, withLayout } from './timings';

/*
 * The song editor's writes to the saved list (src/plan/savedSongs.ts). A built-in song that was edited is
 * saved here too, under its own id, and stands in for the original everywhere.
 */

/** The write was refused, since it would have replaced an edit the reader hasn't seen. Trying again can't help. */
export class Refused extends Error {}
/** That edit is one this version can't read. */
export class UnreadEdit extends Refused {}
/** That edit is newer than the copy the draft started from. */
export class NewerEdit extends Refused {
  stored: SavedSong | undefined;
  constructor(message: string, stored?: SavedSong) {
    super(message);
    this.stored = stored;
  }
}
/** The song was deleted elsewhere. Only for a lesson's song, whose answers save by themselves: a draft someone chooses to save may bring its song back. */
export class Deleted extends Refused {}

/** The stored song a write is about to replace. An edit another tab has just synced in stays if this version can't read it, or if it isn't the one `from` names. */
async function replaceable(r: Reader, id: string, from?: SavedSong) {
  const stored = await r.get('songs', id);
  if (!stored && from && isLesson(from)) {
    const byId = new Map(savedSongs());
    byId.delete(id);
    showSongs(byId);
    throw new Deleted('The song was deleted');
  }
  if (!stored) return stored;
  if (!readable(stored)) {
    showUnread(id, stored);
    throw new UnreadEdit('The saved song is from a newer version');
  }
  if (from && !sameEdit(stored, from)) {
    showSongs(new Map(savedSongs()).set(id, stored));
    throw new NewerEdit('The saved song has a newer edit', stored);
  }
  return stored;
}

/**
 * Saves first and shows after, so a failed write leaves the screens on what is stored. Throws StorageError.
 * Old taps on the user's own song take the shape they were made on in the same write, before the chart
 * changes under them. A built-in song's edit keeps its taps apart already (timings.ts timingFor).
 * `from` is the copy the draft started from: any other edit stored by now stays, and is shown.
 */
export async function saveSong(u: SavedSong, from?: SavedSong) {
  const taps = await (await appDb()).update(['songs', 'timings'], async (r) => {
    const before = await replaceable(r, u.id, from);
    const old = before && !songById(u.id) ? await r.get('timings', u.id) : undefined;
    const stamped = before && old && withLayout(toSong(before), old);
    return { ops: [{ store: 'songs', key: u.id, value: u }, ...(stamped ? [{ store: 'timings' as const, key: u.id, value: stamped }] : [])], result: stamped };
  });
  if (taps) showTiming(taps);
  showSongs(new Map(savedSongs()).set(u.id, u));
}

/**
 * Deletes the song and its timing in one transaction: a timing left behind would steer nothing. A lesson's song takes what was
 * first read with it and marks the lesson as removed, or a computer would store it again. A built-in song goes back to the
 * original instead, whose own timing was never touched. `from` is as in `saveSong`.
 */
export async function deleteSong(id: string, from?: SavedSong) {
  const db = await appDb();
  const timing = songById(id) ? editedKey(id) : id;
  await db.update(['songs', 'timings', 'readings', 'lessons'], async (r) => {
    const song = await replaceable(r, id, from);
    const lesson: Op[] = song && isLesson(song) ? [{ store: 'readings', key: id }, { store: 'lessons', key: id, value: removedRecord(song, await r.get('lessons', id)) }] : [];
    return { ops: [{ store: 'songs', key: id }, { store: 'timings', key: timing }, ...lesson], result: undefined };
  });
  forgetTiming(timing);
  const byId = new Map(savedSongs());
  byId.delete(id);
  showSongs(byId);
}
