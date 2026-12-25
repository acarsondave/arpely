import type { Hit, Score } from '../audio/player';
import type { Song } from '../plan/songs';
import { songTab } from '../riffs/chartTab';
import { perform } from '../riffs/perform';
import type { UserRiff } from '../store/db';
import type { Timeline } from './timeline';

/** The strum steps back while the song's own tab plays over it. */
const BEHIND = 0.55;

/**
 * A song as the guitar plays it, in song seconds: its chart's chords in the strum it gives, and its saved tab on a
 * second guitar over the bars it covers. A strum the chart gives without a count isn't guessed at: each chord is
 * struck once, where it comes in (chordBar.ts).
 */
export function backing(song: Song, t: Timeline, saved?: UserRiff): Score {
  const chords = songTab(song, t);
  const slots = t.bars.length * chords.bar;
  const hits = inSeconds(perform({ ...chords, slots }), t.barSeconds / chords.bar, song.capo);
  if (!saved?.notes.length) return { hits, length: t.total };

  const own = songTab(song, t, saved);
  const until = own.own * t.barSeconds;
  const covered = <T extends { t: number }>(xs: readonly T[]) => xs.filter((x) => x.t < own.own * own.bar);
  const tab = perform({ notes: covered(own.notes), marks: covered(own.marks), slots: own.own * own.bar, bar: own.bar });
  const lead = inSeconds(tab, t.barSeconds / own.bar, song.capo).map((h) => ({ ...h, part: 1, until: Math.min(h.until ?? until, until) }));
  return { hits: [...hits.map((h) => (h.t < until ? { ...h, gain: h.gain * BEHIND } : h)), ...lead].sort((a, b) => a.t - b.t), length: t.total };
}

/** Slots to seconds, up by the capo the shapes are played behind. */
const inSeconds = ({ hits }: Score, slot: number, capo = 0): Hit[] =>
  hits.map((h) => ({
    ...h,
    t: h.t * slot,
    midi: h.midi + capo,
    until: h.until === undefined ? undefined : h.until * slot,
    waver: h.waver === undefined ? undefined : h.waver * slot,
    glides: h.glides?.map((g) => ({ ...g, t: g.t * slot, over: g.over * slot })),
  }));
