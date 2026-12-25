import type { SavedSong } from '../store/db';
import type { LessonChord, LessonPart, LessonSong, LessonStrum } from '../store/lessonSong';
import type { BarChord } from './barChords';
import type { Bar, Song } from './songs';

/** Silence in a chart, as a sheet prints it. */
export const NO_CHORD = 'N.C.';
/** What a chart plays at until its speed is known. */
export const UNKNOWN_BPM = 80;

type Loose = Record<string, unknown>;
const isObj = (v: unknown): v is Loose => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string';
const above0 = (v: unknown): v is number => Number.isFinite(v) && Number(v) > 0;
/** Bars in all: past any song, and few enough that a broken number can't fill the memory. */
const MAX_BARS = 2000;
const maybe = (v: unknown, is: (v: unknown) => boolean) => v === undefined || is(v);
const listOf = (v: unknown, is: (v: Loose) => boolean) => Array.isArray(v) && v.every((x) => isObj(x) && is(x));
const strings = (v: unknown) => Array.isArray(v) && v.every(str);

const isStrum = (s: Loose) => str(s.id) && str(s.name) && str(s.slots) && /^[DUX-]*$/.test(s.slots) && Number.isInteger(s.bars) && above0(s.bars) && s.slots.length % s.bars === 0;
const isPart = (p: Loose) =>
  str(p.id) && str(p.label) && maybe(p.at, Number.isFinite) && (p.strum === null || str(p.strum)) &&
  listOf(p.chords, (c) => str(c.id) && (c.name === null || (str(c.name) && c.name !== '')) && above0(c.beats) && maybe(c.at, Number.isFinite));
const isDoubt = (d: Loose) => str(d.id) && str(d.about) && str(d.why) && str(d.said) && maybe(d.chords, strings) && maybe(d.options, (o) => listOf(o, () => true));

/** Whether the parts, once each and then as played, come to a length a song could have. */
function fits(u: LessonSong): boolean {
  const bars = new Map(u.sections.map((p) => [p.id, p.chords.reduce((n, c) => n + c.beats, 0) / u.beatsPerBar]));
  return [...bars.values(), ...u.order.map((id) => bars.get(id) ?? 0)].reduce((a, b) => a + b, 0) <= MAX_BARS;
}

/** Which of the two kinds of saved song this is. */
export const isLesson = (u: SavedSong): u is LessonSong => 'format' in u;
/** Read from a lesson but not saved yet, so not one of the reader's songs. */
export const isDraft = (u: SavedSong): u is LessonSong => isLesson(u) && !!u.draft;
/** Looked over and wanted: from here on it is one of the reader's songs. */
export function undraft(l: LessonSong): LessonSong {
  const { draft, ...song } = l;
  return draft ? song : l;
}

/** Whether a stored record is a lesson song this version can show whole. */
export function readableLesson(x: unknown): x is LessonSong {
  return (
    isObj(x) && x.format === 2 && str(x.id) && str(x.title) && str(x.artist) && str(x.tuning) &&
    Number.isInteger(x.capo) && Number(x.capo) >= 0 &&
    (x.bpm === null || (Number(x.bpm) >= 1 && Number(x.bpm) <= 1000 && Number.isFinite(x.bpm))) &&
    Number.isInteger(x.beatsPerBar) && Number(x.beatsPerBar) >= 2 && Number(x.beatsPerBar) <= 12 &&
    listOf(x.strums, isStrum) && listOf(x.sections, isPart) && strings(x.order) && listOf(x.doubts, isDoubt) && strings(x.notes) && maybe(x.asked, Number.isFinite) && maybe(x.draft, (v) => v === true) &&
    isObj(x.lesson) && str(x.lesson.id) && str(x.lesson.title) && str(x.lesson.by) && Number.isFinite(x.lesson.seconds) && maybe(x.youtubeId, str) && Number.isFinite(x.updatedAt) &&
    fits(x as LessonSong)
  );
}

/** One bar's strum, resting where nothing sounds; empty when the strum isn't known. */
function strumIn(strum: LessonStrum | undefined, bar: number, chords: readonly BarChord[], beatsPerBar: number): string {
  if (!strum?.slots) return '';
  const steps = strum.slots.length / strum.bars;
  const from = (bar % strum.bars) * steps;
  return [...strum.slots.slice(from, from + steps)]
    .map((s, i) => (chords.findLast((c) => c.at <= (i * beatsPerBar) / steps + 1e-6)?.chord === NO_CHORD ? '-' : s))
    .join('');
}

/** Thirds of a beat don't add up to a whole one exactly, and what is left over would make a bar of its own. */
function snapped(beat: number): number {
  const whole = Math.round(beat);
  return Math.abs(beat - whole) < 0.01 ? whole : beat;
}

/** One chord's stay in one bar: a chord longer than what is left of its bar goes on in the next. */
export type Piece = { of: LessonChord; /** Beat of the bar it comes in on. */ at: number; beats: number; /** Whether the chord starts here, rather than going on from the bar before. */ first: boolean };

/** A part's row of chords cut into bars. The last bar may hold fewer beats than the others. */
export function piecesOf(part: LessonPart, beatsPerBar: number): Piece[][] {
  const bars: Piece[][] = [];
  let beat = 0;
  for (const of of part.chords) {
    const end = snapped(beat + of.beats);
    // Into the bar it starts in, then from the top of every bar it lasts through.
    for (let at = beat; at < end; ) {
      const next = Math.min(end, (Math.floor(at / beatsPerBar) + 1) * beatsPerBar);
      (bars[Math.floor(at / beatsPerBar)] ??= []).push({ of, at: at % beatsPerBar, beats: next - at, first: at === beat });
      at = next;
    }
    beat = end;
  }
  return bars;
}

/** A part as the chart screens play it. A last bar the row doesn't fill holds its last chord to the end. */
function barsOf(part: LessonPart, beatsPerBar: number, strum: LessonStrum | undefined): Bar[] {
  return piecesOf(part, beatsPerBar).map((pieces, i) => {
    const chords = pieces.map((p) => ({ chord: p.of.name ?? NO_CHORD, at: p.at }));
    const [first, ...then] = chords;
    return { chord: first?.chord ?? NO_CHORD, ...(then.length ? { then } : {}), strum: strumIn(strum, i, chords, beatsPerBar) };
  });
}

/** The song as the chart screens play it: its parts in the order they are played, in bars. */
export function chartOf(u: LessonSong): Song {
  const parts = new Map(u.sections.map((p) => [p.id, p]));
  const strums = new Map(u.strums.map((s) => [s.id, s]));
  const played = u.order.flatMap((id) => parts.get(id) ?? []);
  const sections = (played.length ? played : u.sections)
    .map((p) => ({ label: p.label, bars: barsOf(p, u.beatsPerBar, strums.get(p.strum ?? '')) }))
    .filter((s) => s.bars.length > 0);
  const names = u.sections.flatMap((p) => p.chords.flatMap((c) => c.name ?? []));
  const main = u.strums.find((s) => !s.alternative);
  return {
    id: u.id,
    title: u.title,
    artist: u.artist,
    bpm: u.bpm ?? UNKNOWN_BPM,
    beatsPerBar: u.beatsPerBar,
    ...(u.capo ? { capo: u.capo } : {}),
    strum: strumIn(main, 0, [], u.beatsPerBar),
    slotted: true,
    chords: [...new Set(names)],
    sections,
    ...(u.youtubeId ? { youtubeId: u.youtubeId } : {}),
    lessonYoutubeId: u.lesson.id,
  };
}
