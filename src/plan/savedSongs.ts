import { useSyncExternalStore } from 'react';
import { rereads, type SavedSong, type UserSong } from '../store/db';
import { appDb } from '../store/prefs';
import { chordsOf, readableBar } from './barChords';
import { chartOf, isDraft, isLesson, readableLesson } from './lessonChart';
import { songById, SONGS, type Song } from './songs';

/*
 * The song list as every screen shows it: the user's own songs, then the built-in ones as last edited.
 * Read once here; the chart editor (src/songs/saveSong.ts) writes through it.
 */

/** A saved song as the chart screens read it. */
export function toSong(u: SavedSong): Song {
  if (isLesson(u)) return chartOf(u);
  // The editor has no field for the lesson, so an edited built-in song keeps the original's.
  const lessonYoutubeId = songById(u.id)?.lessonYoutubeId;
  return {
    id: u.id,
    title: u.title,
    artist: u.artist,
    bpm: u.bpm,
    beatsPerBar: u.beatsPerBar,
    ...(u.capo ? { capo: u.capo } : {}),
    strum: u.strum,
    slotted: true,
    chords: [...new Set(u.sections.flatMap((s) => s.bars.flatMap((b) => chordsOf(b).map((c) => c.chord))))],
    sections: u.sections.map((s) => ({ label: s.label, bars: s.bars.map((b) => ({ ...b })) })),
    ...(u.youtubeId ? { youtubeId: u.youtubeId } : {}),
    ...(lessonYoutubeId ? { lessonYoutubeId } : {}),
  };
}

/** Whether a stored record is one this version can play; anything else is kept, named in `unread` and not shown. */
export function readable(x: unknown): x is SavedSong {
  if (x && typeof x === 'object' && 'format' in x) return readableLesson(x);
  const u = x as Partial<UserSong> | null;
  return (
    !!u &&
    typeof u.id === 'string' &&
    typeof u.title === 'string' &&
    typeof u.bpm === 'number' &&
    (u.beatsPerBar === 3 || u.beatsPerBar === 4 || u.beatsPerBar === 6) &&
    typeof u.strum === 'string' &&
    Array.isArray(u.sections) &&
    u.sections.every((s: UserSong['sections'][number] | null) => !!s && Array.isArray(s.bars) && s.bars.every((b) => readableBar(b, u.beatsPerBar ?? 0)))
  );
}

/* The saved songs, read once and written through. */

/** The built-in songs in catalogue order, each as last edited. */
const builtIn = (byId: ReadonlyMap<string, SavedSong>) =>
  SONGS.map((s) => {
    const edited = byId.get(s.id);
    return edited ? toSong(edited) : s;
  });

type Mine = { status: 'loading' | 'ready' | 'failed'; byId: ReadonlyMap<string, SavedSong>; songs: readonly Song[]; /** Stored songs this version can't play: id and title, empty when that can't be read either. */ unread: ReadonlyMap<string, string>; error: unknown };
let state: Mine = { status: 'loading', byId: new Map(), songs: SONGS, unread: new Map(), error: null };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Shows this list on every screen; the write that made it comes first. */
export function showSongs(byId: ReadonlyMap<string, SavedSong>, unread = state.unread) {
  // Newest edit first: the song just written is the one being looked for.
  const own = [...byId.values()].filter((u) => !songById(u.id) && !isDraft(u)).sort((a, b) => b.updatedAt - a.updatedAt);
  const songs = [...own.map(toSong), ...builtIn(byId)];
  state = { status: 'ready', byId, songs, unread, error: null };
  listeners.forEach((l) => l());
}

type Stored = Partial<SavedSong> | null;
const titled = (u: Stored) => (typeof u?.title === 'string' ? u.title.trim() : '');

/** Moves a song to `unread`: a write found that a newer edit, one this version can't play, has taken its place. */
export function showUnread(id: string, stored: Stored) {
  const byId = new Map(state.byId);
  byId.delete(id);
  showSongs(byId, new Map(state.unread).set(id, titled(stored)));
}

function load() {
  loading ??= appDb()
    .then((db) => db.getAll('songs'))
    .then(
      (all) => {
        const byId = new Map(all.filter(readable).map((u) => [u.id, u]));
        showSongs(byId, new Map(all.flatMap((u: SavedSong | null) => (u && !byId.has(u.id) ? [[u.id, titled(u)] as const] : []))));
      },
      (error: unknown) => {
        loading = null;
        state = { ...state, status: 'failed', error };
        listeners.forEach((l) => l());
      },
    );
}

function reload() {
  loading = null;
  load();
}
rereads.add(reload);

/** Shows a song just stored from outside the song screens. Before the list has been read there is nothing to add it to, so it is read. */
export function showSaved(u: SavedSong) {
  if (state.status === 'ready') showSongs(new Map(state.byId).set(u.id, u));
  else reload();
}

/** The saved songs as last read, by id. */
export const savedSongs = () => state.byId;

const subscribe = (l: () => void) => {
  listeners.add(l);
  load();
  return () => listeners.delete(l);
};

export const useMySongs = () => useSyncExternalStore(subscribe, () => state);
