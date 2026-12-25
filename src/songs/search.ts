import { APP_PATHS } from '../app/paths';
import type { ChordName } from '../store/chords';
import { songById, type Song } from '../plan/songs';
import { timeline } from './timeline';

/*
 * The Songs tab's plain logic: what a search finds and which chart a link opens. Kept out of the
 * components so the deep link and the matching can be tested without a DOM.
 */

/** Lower case, accents and curly quotes folded, so "knockin'" finds "Knockin’ on Heaven’s Door". */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[‘’ʼ]/g, "'")
    .toLowerCase()
    .trim();

/** Songs whose title or artist contains the query; an empty query is the whole list, in catalogue order. */
export function searchSongs(songs: readonly Song[], query: string): readonly Song[] {
  const q = fold(query);
  if (!q) return songs;
  return songs.filter((s) => fold(s.title).includes(q) || fold(s.artist).includes(q));
}

/** Where the query falls in a title, for the highlight; null when the match was on the artist. */
export function hitIn(text: string, query: string): [number, number] | null {
  const q = fold(query);
  if (!q) return null;
  const folded = fold(text);
  // Offsets only carry over while folding kept one character per character (no accent was split off).
  if (folded.length !== text.trim().length) return null;
  const i = folded.indexOf(q);
  return i < 0 ? null : [i, i + q.length];
}

const SONG_PARAM = 'song';
const TIMING_PARAM = 'timing';
const EDIT_PARAM = 'edit';
const NEW_PARAM = 'new';
/** Ids of songs written on this device; they live in IndexedDB, so the catalogue can't resolve them. */
export const MINE_PREFIX = 'my-';

/** The `?song=` id in a query string, or null when there is none. */
function songParam(search: string): string | null {
  const id = new URLSearchParams(search).get(SONG_PARAM);
  return id ? id : null;
}

/**
 * What a Songs URL opens: the library, a chart, or a link to a chart the catalogue doesn't have. The
 * last is its own case so the page can say so rather than quietly showing the list.
 */
export type SongsView =
  | { kind: 'library' }
  | { kind: 'new' }
  | { kind: 'song' | 'timing' | 'edit'; song: Song<ChordName> }
  | { kind: 'missing'; id: string }
  /** A song of the reader's own: the page waits for the stored list before it knows if it exists. */
  | { kind: 'mine'; id: string; open: 'song' | 'timing' | 'edit' };

export function songsView(search: string): SongsView {
  const params = new URLSearchParams(search);
  const id = songParam(search);
  if (id === null) return { kind: params.has(NEW_PARAM) ? 'new' : 'library' };
  const open = params.has(EDIT_PARAM) ? 'edit' : params.has(TIMING_PARAM) ? 'timing' : 'song';
  if (id.startsWith(MINE_PREFIX)) return { kind: 'mine', id, open };
  const song = songById(id);
  if (!song) return { kind: 'missing', id };
  return { kind: open, song };
}

export const songPath = (id: string) => `${APP_PATHS.songs}?${SONG_PARAM}=${encodeURIComponent(id)}`;
/** The timing editor for a song: `?song=<id>&timing`. */
export const timingPath = (id: string) => `${songPath(id)}&${TIMING_PARAM}`;
/** The chart editor: `?song=<id>&edit` for any song, `?new` for a blank one. */
export const editPath = (id: string) => `${songPath(id)}&${EDIT_PARAM}`;
export const newSongPath = `${APP_PATHS.songs}?${NEW_PARAM}`;

/** The chart's length at full tempo, as the inspector and the scrubber print it. */
export const songSeconds = (song: Song) => timeline(song).total;
