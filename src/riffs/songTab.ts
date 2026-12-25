import { APP_PATHS } from '../app/paths';
import type { UserRiff } from '../store/db';
import type { Song } from '../plan/songs';
import { songPath } from '../songs/search';
import { inEighths } from '../songs/strum';
import { NEW_RIFF, RIFF_PARAM, riffEditPath } from './paths';

/*
 * A song's tab (r-toggle): a saved riff that names the song it was written for. Bar n of the tab is
 * bar n of the chart, so the Chords and Tab views map 1:1 and share the chart's clock.
 */

export const SONG_TAB_PARAM = 'song';
/** The chart with Tab showing: where the tab editor hands back to. */
export const TAB_VIEW = 'tab';
export const songTabView = (id: string) => `${songPath(id)}&${TAB_VIEW}`;

/** The editor for a song's first tab: `?riff=new&song=<id>`, `&tap` to start on the tap grid. */
export const newSongTabPath = (songId: string, tap = false) => `${APP_PATHS.songs}?${RIFF_PARAM}=${NEW_RIFF}&${SONG_TAB_PARAM}=${encodeURIComponent(songId)}${tap ? '&tap' : ''}`;

/** The editor for a song's saved tab, opened from its chart: naming the song sends Save and Close back there, not to the drill. */
export const editSongTabPath = (riffId: string, songId: string) => `${riffEditPath(riffId)}&${SONG_TAB_PARAM}=${encodeURIComponent(songId)}`;

/** The newest tab saved for a song; there is one per song in practice, newest wins if an edit raced. */
export function tabFor(riffs: readonly UserRiff[], songId: string): UserRiff | undefined {
  let best: UserRiff | undefined;
  for (const r of riffs) if (r.songId === songId && (!best || r.updatedAt > best.updatedAt)) best = r;
  return best;
}

/** `bar`: slots in one of the song's bars, `beats`: how many are counted in it, `barSeconds`: how long it lasts. */
export type SongTiming = { bar: number; beats: number; barSeconds: number };

/** A tab's slots are eighth notes. A 4/4 chart counts quarter beats, so a bar holds twice that; a 6/8 chart already counts eighths. */
export const songTiming = (song: Pick<Song, 'bpm' | 'beatsPerBar'>): SongTiming => ({
  bar: inEighths(song.beatsPerBar) ? song.beatsPerBar : song.beatsPerBar * 2,
  beats: song.beatsPerBar,
  barSeconds: (60 / song.bpm) * song.beatsPerBar,
});
