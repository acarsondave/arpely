import { UNKNOWN_BPM } from '../../plan/lessonChart';
import type { Doubt, LessonChord, LessonPart, LessonSong } from '../../store/lessonSong';
import { inEighths } from '../strum';

/*
 * What checking a lesson's song can change, as pure edits of a copy, so a field from a later version stays. An edit
 * settles the doubts it answers: nobody is asked again about something they have just set.
 */

export type Edit = (l: LessonSong) => LessonSong;
type Change = { name?: string | null; beats?: number };

const freshId = () => crypto.randomUUID().slice(0, 8);

type Option = NonNullable<Doubt['options']>[number];
const withOptions = (l: LessonSong, f: (o: Option) => Option): LessonSong => ({ ...l, doubts: l.doubts.map((d) => (d.options ? { ...d, options: d.options.map(f) } : d)) });

/** The doubts without these chords: one that was about them alone is settled. */
const without = (doubts: Doubt[], ids: readonly string[], about: (d: Doubt) => boolean = () => true) =>
  doubts.flatMap((d) => {
    if (!d.chords?.length || !about(d)) return [d];
    const chords = d.chords.filter((c) => !ids.includes(c));
    return chords.length ? [{ ...d, chords }] : [];
  });

export const settle = (l: LessonSong, id: string): LessonSong => ({ ...l, doubts: l.doubts.filter((d) => d.id !== id) });
/** One doubt, settled for these of its chords. */
export const settleChords = (l: LessonSong, id: string, chords: readonly string[]): LessonSong => ({ ...l, doubts: without(l.doubts, chords, (d) => d.id === id) });
const settleAbout = (l: LessonSong, about: string): LessonSong => ({ ...l, doubts: l.doubts.filter((d) => d.about !== about) });

const mapParts = (l: LessonSong, f: (p: LessonPart) => LessonPart): LessonSong => ({ ...l, sections: l.sections.map(f) });

/** Names or lengths, for each of these chords. A new name leaves a doubt about the length, and the other way round. */
export function changeChords(l: LessonSong, ids: readonly string[], to: Change): LessonSong {
  const next = mapParts(l, (p) => ({ ...p, chords: p.chords.map((c) => (ids.includes(c.id) ? { ...c, ...to } : c)) }));
  return { ...next, doubts: without(l.doubts, ids, (d) => (d.about === 'chord' && to.name !== undefined) || (d.about === 'length' && to.beats !== undefined)) };
}

/** A part always keeps one chord; to be rid of the last, the part goes. */
export function removeChord(l: LessonSong, id: string): LessonSong {
  if (l.sections.some((p) => p.chords.length === 1 && p.chords[0]?.id === id)) return l;
  return { ...mapParts(l, (p) => ({ ...p, chords: p.chords.filter((c) => c.id !== id) })), doubts: without(l.doubts, [id]) };
}

/** One more bar of the same chord, after this one: the likeliest next one, and changed in a tap. */
export function addAfter(l: LessonSong, id: string, added = freshId()): LessonSong {
  return mapParts(l, (p) => ({ ...p, chords: p.chords.flatMap((c) => (c.id === id ? [c, { id: added, name: c.name, beats: l.beatsPerBar }] : [c])) }));
}

export const setSpeed = (l: LessonSong, bpm: number): LessonSong => ({ ...settleAbout(l, 'speed'), bpm });
/** The beat was counted twice too fast, or too slow. The lengths are recounted with it, so the chart stays in step with the lesson. */
export function recount(l: LessonSong, by: 0.5 | 2): LessonSong {
  const next = mapParts(setSpeed(l, (l.bpm ?? UNKNOWN_BPM) * by), (p) => ({ ...p, chords: p.chords.map((c) => ({ ...c, beats: c.beats * by })) }));
  // The lengths still to choose between are counted in the same beats.
  return withOptions(next, (o) => (o.beats === undefined ? o : { ...o, beats: o.beats * by }));
}
export const setCapo = (l: LessonSong, capo: number): LessonSong => ({ ...settleAbout(l, 'capo'), capo });

/** The steps of one bar for a new count: cut, or filled up with rests. */
const refit = (slots: string, bars: number, was: number, now: number) => {
  const steps = slots.length / bars;
  const to = (steps / was) * now;
  // Counted in eighths a step is a whole count, so strokes placed between beats have nowhere to go.
  if (!Number.isInteger(to) || inEighths(was) !== inEighths(now)) return plainStrum(now).repeat(bars);
  return Array.from({ length: bars }, (_, i) => slots.slice(i * steps, (i + 1) * steps).slice(0, to).padEnd(to, '-')).join('');
};
/** Lengths are in beats, so counting in 3 instead of 4 moves the bar lines and nothing else. Strums are cut or filled to the new bar. */
export function setCount(l: LessonSong, beatsPerBar: number): LessonSong {
  const fit = (slots: string, bars: number) => slots && refit(slots, bars, l.beatsPerBar, beatsPerBar);
  const next = { ...l, beatsPerBar, strums: l.strums.map((s) => ({ ...s, slots: fit(s.slots, s.bars) })) };
  return withOptions(next, (o) => (o.slots ? { ...o, slots: fit(o.slots, 1) } : o));
}

export const emptyStrum = (beats: number) => '-'.repeat(inEighths(beats) ? beats : beats * 2);
/** Downs on the beats. */
const plainStrum = (beats: number) => (inEighths(beats) ? 'D--' : 'D-').repeat(inEighths(beats) ? beats / 3 : beats);

/** Strums made here are told from the lesson's own by their id, so one nothing plays any more can go. */
const OWN = 'own-';
export type Strum = { slots: string; bars: number };
export const strumOf = (l: LessonSong, part: LessonPart | undefined) => l.strums.find((s) => s.id === part?.strum);

/** The strums without a doubt about one that `before` played and `after` doesn't. One no part ever played stays in question. */
function strumDoubts(before: LessonSong, after: LessonSong): Doubt[] {
  const [was, is] = [before, after].map((l) => new Set(l.sections.map((p) => p.strum)));
  return after.doubts.filter((d) => d.about !== 'strum' || d.strum === undefined || !was?.has(d.strum) || !!is?.has(d.strum));
}

/** Fills in a strum the lesson never gave, for every part that plays it. */
export function fillStrum(l: LessonSong, doubt: Doubt, { slots, bars }: Strum): LessonSong {
  return { ...settle(l, doubt.id), strums: l.strums.map((s) => (s.id === doubt.strum ? { ...s, slots, bars } : s)) };
}

/** This strum for these parts. A doubt about a strum is settled once no part plays it any more, or it is the one picked. */
export function setStrum(l: LessonSong, { slots, bars }: Strum, parts: readonly string[]): LessonSong {
  const same = l.strums.find((s) => s.slots === slots && s.bars === bars);
  const id = same?.id ?? OWN + freshId();
  const next = mapParts(l, (p) => (parts.includes(p.id) ? { ...p, strum: id } : p));
  const used = new Set(next.sections.map((p) => p.strum));
  return {
    ...next,
    strums: [...l.strums, ...(same ? [] : [{ id, name: 'Yours', slots, bars }])].filter((s) => used.has(s.id) || !s.id.startsWith(OWN)),
    doubts: strumDoubts(l, next).filter((d) => d.about !== 'strum' || (d.strum !== undefined && d.strum !== id)),
  };
}

/** The parts as played. A lesson that never gives an order plays each once, as taught. */
export const orderOf = (l: LessonSong) => (l.order.length ? l.order : l.sections.map((p) => p.id));
export const setOrder = (l: LessonSong, order: string[]): LessonSong => ({ ...settleAbout(l, 'order'), order });
/** This order is right: written down, so a part added later doesn't join it unasked. */
export const keepOrder = (l: LessonSong): LessonSong => ({ ...settleAbout(l, 'order'), order: orderOf(l) });

export const renamePart = (l: LessonSong, id: string, label: string) => mapParts(l, (p) => (p.id === id ? { ...p, label } : p));
/** A new part holds one bar to start from, and is played last. */
export function addPart(l: LessonSong, label: string, id = freshId()): LessonSong {
  const like = l.sections.at(-1);
  const chord: LessonChord = { id: freshId(), name: like?.chords[0]?.name ?? 'G', beats: l.beatsPerBar };
  return { ...l, sections: [...l.sections, { id, label, strum: like?.strum ?? null, chords: [chord] }], order: l.order.length ? [...l.order, id] : l.order };
}
/** The last part can't go: a song always has something to play. */
export function removePart(l: LessonSong, id: string): LessonSong {
  const gone = l.sections.find((p) => p.id === id);
  if (!gone || l.sections.length === 1) return l;
  const next = { ...l, sections: l.sections.filter((p) => p !== gone), order: l.order.filter((x) => x !== id), doubts: without(l.doubts, gone.chords.map((c) => c.id)) };
  return { ...next, doubts: strumDoubts(l, next) };
}

export const partWith = (l: LessonSong, chord: string | undefined) => l.sections.find((p) => p.chords.some((c) => c.id === chord));
export const chordOf = (l: LessonSong, id: string | undefined) => partWith(l, id)?.chords.find((c) => c.id === id);

/** Beats into its part where a chord comes in. */
function beatOf(part: LessonPart, id: string): number {
  const at = part.chords.findIndex((c) => c.id === id);
  return part.chords.slice(0, at).reduce((n, c) => n + c.beats, 0);
}
/** The bar a chord comes in on, counted from 1 inside its part. */
export function barNumber(l: LessonSong, id: string): number {
  const part = partWith(l, id);
  // A hair over, so thirds of a beat that add up to just under a bar still count as one.
  return part ? Math.floor((beatOf(part, id) + 0.01) / l.beatsPerBar) + 1 : 1;
}

/** Seconds into the lesson where a chord is heard: as measured, or counted on from the last chord that was. */
function timeOf(l: LessonSong, id: string): number | null {
  const part = partWith(l, id);
  if (!part) return null;
  const upTo = part.chords.slice(0, part.chords.findIndex((c) => c.id === id) + 1);
  const known = upTo.findLast((c) => c.at !== undefined);
  const from = known?.at ?? part.at;
  if (from === undefined) return null;
  // With no speed there is nothing to count on with: the last place known is the nearest there is.
  if (l.bpm === null) return from;
  return from + ((beatOf(part, id) - (known ? beatOf(part, known.id) : 0)) * 60) / (l.bpm ?? UNKNOWN_BPM);
}

/** Without a `to` it plays on: how long a bar lasts isn't known. */
export type Span = { from: number; to?: number };
const FIRST_BARS = 4;
/** What to hear of the lesson: a bar before the chord, as a run-up, to a bar after it. With no chord in question, the start of the first part. Null when the reading never placed it. */
export function spanOf(l: LessonSong, chord?: string): Span | null {
  const at = chord === undefined ? l.sections.find((p) => p.at !== undefined)?.at : timeOf(l, chord);
  if (at === undefined || at === null) return null;
  if (l.bpm === null) return { from: at };
  const bar = (l.beatsPerBar * 60) / l.bpm;
  if (chord === undefined) return { from: at, to: at + bar * FIRST_BARS };
  const lasts = ((chordOf(l, chord)?.beats ?? 0) * 60) / l.bpm;
  return { from: Math.max(0, at - bar), to: at + lasts + bar };
}

export const chordNames = (l: LessonSong) => [...new Set(l.sections.flatMap((p) => p.chords.flatMap((c) => c.name ?? [])))];

/** "3 beats", "1 bar", "2 bars": a length the way a player counts it. */
export function sayLength(beats: number, beatsPerBar: number): string {
  if (beats % beatsPerBar === 0) return beats === beatsPerBar ? '1 bar' : `${beats / beatsPerBar} bars`;
  return beats === 1 ? '1 beat' : `${Number(beats.toFixed(2))} beats`;
}
