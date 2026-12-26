import type { UserRiff } from '../store/db';
import type { Song } from '../plan/songs';
import { chordsOf } from '../plan/barChords';
import { NO_CHORD } from '../plan/lessonChart';
import { shapeOf } from '../ui/Chord';
import { countsFor, inEighths, strumFor } from '../songs/strum';
import type { Timeline } from '../songs/timeline';
import { chordBar, type Hand, type Stroke } from './chordBar';
import type { Mark, Note } from './model';

export type { Stroke } from './chordBar';

/*
 * What the Tab view plays from: the song's saved tab, and for every bar it doesn't reach, the chart's own chords
 * written as tab. Those bars are the shapes and strums the Chords view already shows, never a guess at what the record plays.
 */

export type SongTab = {
  /** Slots in a bar. */
  bar: number;
  notes: Note[];
  marks: Mark[];
  strokes: Stroke[];
  /** The strumming hand, by slot, for the count lane. */
  hands: ReadonlyMap<number, Hand>;
  /** Slots where whatever is ringing is stopped. */
  stops: number[];
  /** Slots in a beat, when the bar is cut finer than usual and its length alone doesn't say. */
  beat?: number;
  /** Bars that come from the saved tab; the chords carry on from there. */
  own: number;
  /** The spoken count for each slot of a bar; empty when the bar's slots don't divide into its beats. */
  counts: string[];
};

/** The part of a tab that starts at slot `from` and runs for `slots`, counted from its own start. */
export function cut({ notes, marks, strokes }: { notes: readonly Note[]; marks: readonly Mark[]; strokes: readonly Stroke[] }, from: number, slots: number) {
  const here = <T extends { t: number }>(xs: readonly T[]) => xs.filter((x) => x.t >= from && x.t < from + slots).map((x) => ({ ...x, t: x.t - from }));
  return { notes: here(notes), marks: here(marks), strokes: here(strokes) };
}

/** Whether every chord of the chart can be written as tab. One nobody has drawn would leave a hole that reads as a rest. */
export const allDrawn = (t: Timeline) => t.bars.every((b) => chordsOf(b).every(({ chord }) => chord === NO_CHORD || shapeOf(chord)));

/** Eighth notes in a bar of the song: a chart in 6/8 is already counted in eighths. */
const barSlots = (song: Pick<Song, 'beatsPerBar'>) => (inEighths(song.beatsPerBar) ? song.beatsPerBar : song.beatsPerBar * 2);

/** How many times finer the slots must be for every chord to come in on one: a lesson's chord may start between them. */
function finer(song: Song, t: Timeline, bar: number): number {
  const starts = [...new Set(t.bars.flatMap((b) => chordsOf(b).map((c) => (c.at * bar) / song.beatsPerBar)))];
  return [1, 2, 3, 4].find((k) => starts.every((at) => Math.abs(at * k - Math.round(at * k)) < 0.1)) ?? 4;
}

export function songTab(song: Song, t: Timeline, saved?: UserRiff): SongTab {
  const strummed = Math.max(barSlots(song), ...t.bars.map((b) => strumFor(song, b.strum)).map((s) => (s.counts ? s.strokes.length : 0)));
  const finest = strummed * finer(song, t, strummed);
  // A tab in quarters is spread onto the song's finer slots, so the bars around it can still be written.
  const by = saved && finest % saved.bar === 0 ? finest / saved.bar : 1;
  const bar = saved ? saved.bar * by : finest;
  const own = saved ? Math.min(t.bars.length, Math.ceil(saved.slots / saved.bar)) : 0;
  const placed = <T extends { t: number }>(xs: readonly T[] = []) => xs.map((x) => ({ ...x, t: x.t * by })).filter((x) => x.t < own * bar);
  const out = { notes: placed(saved?.notes), marks: placed(saved?.marks), strokes: [] as Stroke[], hands: new Map<number, Hand>(), stops: [] as number[] };
  for (const b of t.bars.slice(own)) chordBar(song, b, bar, out);
  const perBeat = bar / song.beatsPerBar;
  return { ...out, bar, ...(bar > barSlots(song) && Number.isInteger(perBeat) ? { beat: perBeat } : {}), own, counts: [1, 2, 4].includes(perBeat) ? countsFor(song.beatsPerBar, perBeat) : [] };
}
