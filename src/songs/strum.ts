import type { Song } from '../plan/songs';

type Stroke = 'D' | 'U' | 'X' | '-';

export type StrumBar = {
  strokes: Stroke[];
  /** The spoken count under each slot (`1 & 2 &`), or null when the sheet gives arrows with no grid. */
  counts: string[] | null;
};

const SUB: Record<number, string[]> = { 1: [''], 2: ['', '&'], 4: ['', 'e', '&', 'a'] };

/** The spoken count for a bar: `1 & 2 &` at two slots a beat. */
export function countsFor(beats: number, perBeat: number) {
  const sub = SUB[perBeat] ?? SUB[2] ?? [''];
  return Array.from({ length: beats }, (_, b) => sub.map((s) => s || String(b + 1))).flat();
}

const toStrokes = (s: string): Stroke[] => [...s].map((c) => (c === 'D' || c === 'U' || c === 'X' ? c : '-'));

/**
 * Lays a sheet's arrows on the bar's count. A gridded string (one symbol per slot) is taken as written.
 * Shorthand is placed only where the placement isn't a guess:
 * - all downs that divide the bar evenly (`DD` is beats 1 and 3);
 * - otherwise the strumming arm's pendulum, which goes down through every on-slot and up through
 *   every off-slot, so each stroke takes the next slot facing its way. `DDUUDU` fills eight slots
 *   exactly that way (`D-DU-UDU`); a string that doesn't fill the bar exactly stays ungridded.
 */
export function gridStrum(pattern: string, beats: number, perBeat: number): StrumBar {
  const slots = beats * perBeat;
  const counts = countsFor(beats, perBeat);
  const given = toStrokes(pattern);
  if (given.length === slots) return { strokes: given, counts };
  const n = given.length;
  if (n > 0 && given.every((s) => s === 'D') && slots % n === 0) {
    return { strokes: Array.from({ length: slots }, (_, i) => (i % (slots / n) === 0 ? 'D' : '-')), counts };
  }
  const out: Stroke[] = Array.from({ length: slots }, () => '-');
  let at = 0;
  for (const s of given) {
    if (s === '-') continue;
    const odd = s === 'U' ? 1 : 0;
    if (at % 2 !== odd) at += 1;
    if (at >= slots) return { strokes: given, counts: null };
    out[at] = s;
    at += 1;
  }
  return at === slots ? { strokes: out, counts } : { strokes: given, counts: null };
}

/** A strum the chart editor wrote: every symbol is a slot, on the bar's count when it fills it and bare arrows when it doesn't. */
export function slottedStrum(pattern: string, beats: number): StrumBar {
  const perBeat = slotsPerBeat(pattern, beats);
  return { strokes: toStrokes(pattern), counts: pattern.length === beats * perBeat ? countsFor(beats, perBeat) : null };
}

/** Whether the bar is counted in eighths: 6/8, 9/8 and 12/8. */
export const inEighths = (beats: number) => beats === 6 || beats === 9 || beats === 12;

/** How many slots a beat has when the sheet doesn't say: one when the bar is counted in eighths, or two when it is written in sixteenths. Sixteen slots in 4/4 are sixteenths too. */
const slotsPerBeat = (pattern: string, beats: number) => (inEighths(beats) ? (pattern.length === beats * 2 ? 2 : 1) : pattern.length === beats * 4 ? 4 : 2);

/**
 * The strum for one bar: the bar's own when the chart gives one, else the song's checked phrase, else
 * its plain strum. A 6/8 song is counted one slot per eighth-note click.
 */
export function strumFor(song: Song, barStrum?: string): StrumBar {
  if (song.slotted) return slottedStrum(barStrum ?? song.strum, song.beatsPerBar);
  const phrase = barStrum === undefined ? song.strumPatterns?.[0] : undefined;
  const beats = phrase?.beatsPerBar ?? song.beatsPerBar;
  const pattern = phrase?.pattern ?? barStrum ?? song.strum;
  return gridStrum(pattern, beats, phrase?.slotsPerBeat ?? slotsPerBeat(pattern, beats));
}

const SAY: Record<Stroke, string> = { D: 'down', U: 'up', X: 'slap', '-': '' };

/** "1 down, 2 down, and up…": what the strip says to a screen reader, ghosts left out. */
export function sayStrum({ strokes, counts }: StrumBar) {
  return strokes
    .map((s, i) => (s === '-' ? '' : counts ? `${counts[i] === '&' ? 'and' : counts[i]} ${SAY[s]}` : SAY[s]))
    .filter(Boolean)
    .join(', ');
}
