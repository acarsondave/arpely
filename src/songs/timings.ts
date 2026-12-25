import { useSyncExternalStore } from 'react';
import { rereads, type SongTiming } from '../store/db';
import { appDb } from '../store/prefs';
import { songById, type Song } from '../plan/songs';

/*
 * The timing editor's data: each section's downbeat tapped against a recording, saved per song on
 * this device. The pure steps (tap, nudge, retake) are here so their rules can be tested without
 * a player; the screen only calls them with the video's time.
 */

/** One slot per section, then the end of the last bar. */
export const slotsOf = (song: Song) => [...song.sections.map((s) => s.label), 'Song end'];

/** The chart's shape: beats in a bar, then each section's bars. Taps made on one shape mean nothing on another. */
const layoutOf = (song: Song) => `${song.beatsPerBar}:${song.sections.map((s) => s.bars.length).join(',')}`;

/** Where an edited built-in song keeps its own taps, so the original's are still there to restore. */
export const editedKey = (id: string) => `${id}#edited`;

/** The key a song's taps are saved under. An edit that leaves the shape and the recording alone shares the original's. */
function timingKey(song: Song): string {
  const original = songById(song.id);
  const same = !original || (layoutOf(original) === layoutOf(song) && original.youtubeId === song.youtubeId);
  return same ? song.id : editedKey(song.id);
}

/** The saved taps that belong to this chart as it stands: made on its shape, against its recording. */
export function timingFor(byId: ReadonlyMap<string, SongTiming>, song: Song): SongTiming | undefined {
  const t = byId.get(timingKey(song));
  if (t && fitsChart(song, t)) return t;
  // Taps made on the original against a pasted link still count once an edit gives the song that same link.
  const original = songById(song.id);
  const first = original && byId.get(song.id);
  return first && first.videoId === song.youtubeId && fitsChart(song, { ...first, layout: first.layout ?? layoutOf(original) }) ? first : undefined;
}

const fitsChart = (song: Song, t: SongTiming) =>
  t.at.length === song.sections.length && (t.layout === undefined || t.layout === layoutOf(song)) && (!song.youtubeId || song.youtubeId === t.videoId);

/** Taps saved without the chart they were made on, with this one written in. Undefined when they name one, or can't be this song's. */
export const withLayout = (song: Song, t: SongTiming): SongTiming | undefined =>
  t.layout === undefined && t.at.length === song.sections.length ? { ...t, layout: layoutOf(song) } : undefined;

const times = (t: SongTiming) => [...t.at, t.end];

export function blankTiming(song: Song, videoId: string): SongTiming {
  return { songId: timingKey(song), videoId, at: song.sections.map(() => null), end: null, beatsPerBar: song.beatsPerBar, layout: layoutOf(song) };
}

/** The first slot still to tap, or -1 when every one is in. */
export const cursorOf = (t: SongTiming) => times(t).findIndex((x) => x === null);
export const timedCount = (t: SongTiming) => times(t).filter((x) => x !== null).length;
export const timeAt = (t: SongTiming, i: number) => times(t)[i] ?? null;

function withSlot(t: SongTiming, i: number, value: number | null): SongTiming {
  const last = t.at.length;
  if (i === last) return { ...t, end: value };
  return { ...t, at: t.at.map((x, j) => (j === i ? value : x)) };
}

/** Where slot i may land: after the nearest tapped slot before it, before the nearest one after it. */
function bounds(t: SongTiming, i: number): { after: number | null; before: number | null } {
  const all = times(t);
  const after = all.slice(0, i).findLast((x) => x !== null) ?? null;
  const before = all.slice(i + 1).find((x) => x !== null) ?? null;
  return { after, before };
}

/** Sections can't land on or out of order: a tenth of a second is the closest two downbeats get. */
const GAP = 0.1;
const fits = (t: SongTiming, i: number, at: number) => {
  const { after, before } = bounds(t, i);
  return at >= 0 && (after === null || at >= after + GAP) && (before === null || at <= before - GAP);
};

/** Marks slot i at `at` seconds, or null when that would put it out of order. */
export function tap(t: SongTiming, i: number, at: number): SongTiming | null {
  const rounded = Math.round(at * 10) / 10;
  return fits(t, i, rounded) ? withSlot(t, i, rounded) : null;
}

/** Moves a tapped slot by `by` seconds; it stops at its neighbours rather than crossing them. */
export function nudge(t: SongTiming, i: number, by: number): SongTiming {
  const now = timeAt(t, i);
  if (now === null) return t;
  return tap(t, i, now + by) ?? t;
}

export const retake = (t: SongTiming, i: number) => withSlot(t, i, null);
export const startOver = (t: SongTiming): SongTiming => ({ ...t, at: t.at.map(() => null), end: null });

/** The chart with these taps on it, when they are for the video the chart plays and fit its sections. */
export function timedSong(song: Song, t: SongTiming | undefined): Song {
  if (!t || !fitsChart(song, t)) return song;
  return {
    ...song,
    youtubeId: t.videoId,
    sections: song.sections.map((s, i) => ({ ...s, atSeconds: t.at[i] ?? undefined })),
    endSeconds: t.end ?? undefined,
  };
}

/** A YouTube video id from a pasted link (watch, youtu.be, shorts, embed, music) or a bare id. */
export function youtubeIdOf(text: string): string | null {
  const s = text.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const id = host === 'youtu.be' ? url.pathname.slice(1) : host === 'youtube.com' || host === 'youtube-nocookie.com' ? (url.searchParams.get('v') ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]) : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/* The saved timings, read once and written through. */

type Timings = { status: 'loading' | 'ready' | 'failed'; byId: ReadonlyMap<string, SongTiming>; error: unknown };
let state: Timings = { status: 'loading', byId: new Map(), error: null };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const set = (next: Timings) => {
  state = next;
  listeners.forEach((l) => l());
};

function load() {
  loading ??= appDb()
    .then((db) => db.getAll('timings'))
    .then(
      (all) => set({ status: 'ready', byId: new Map(all.map((t) => [t.songId, t])), error: null }),
      (error: unknown) => {
        loading = null;
        set({ ...state, status: 'failed', error });
      },
    );
}

// Sync brought timings in: without this a later tap would save over them from the older copy here.
rereads.add(() => {
  loading = null;
  load();
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  load();
  return () => listeners.delete(l);
};

export const useTimings = () => useSyncExternalStore(subscribe, () => state);

/** Shows a timing written along with its song. */
export const showTiming = (t: SongTiming) => set({ ...state, byId: new Map(state.byId).set(t.songId, t) });

/** Drops a deleted timing from what the screens read. */
export function forgetTiming(key: string) {
  const byId = new Map(state.byId);
  if (byId.delete(key)) set({ ...state, byId });
}

/** Saves first and shows after, so a failed write leaves the screen on what is stored. Throws StorageError. */
export async function saveTiming(edit: SongTiming) {
  const t = { ...edit, updatedAt: Date.now() };
  const db = await appDb();
  await db.put('timings', t.songId, t);
  showTiming(t);
}
