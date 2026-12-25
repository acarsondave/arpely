
/* The shape of a riff and its notes, with a few made-up phrases (scale shapes and exercises) for tests and samples. */

/** One note on the tab. s = string 0..5 (0 = high e, 5 = low E, tab order), f = fret, t = slot (eighth notes). */
export type Note = { s: number; f: number; t: number };
/**
 * How a note is played, kept beside the notes so the drill's follower still reads plain pitches. h hammer-on, p pull-off,
 * / and \ slides (each from this note to the next on its string), b bend (`to`: the fret it's bent up to), ~ vibrato,
 * x a muted string, which has no note of its own.
 */
export type Mark = { s: number; t: number; k: 'h' | 'p' | '/' | '\\' | 'b' | '~' | 'x'; to?: number };
/** `bpm` counts slots, not beats; `beat` is the slots in a beat, worked out from the bar when absent (beatIn). */
export type Riff = { name: string; bpm: number; slots: number; bar: number; beat?: number; notes: Note[]; marks?: Mark[] };

export const STRINGS = ['e', 'B', 'G', 'D', 'A', 'E'];
/** Standard tuning, MIDI number of each open string (tab order). Used to name pitches honestly. */
const OPEN = [64, 59, 55, 50, 45, 40] as const;
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
/** The note's MIDI number, for playing it back. */
export const midi = (n: { s: number; f: number }) => (OPEN[n.s] ?? 0) + n.f;
export const pitch = (n: { s: number; f: number }) => NAMES[((OPEN[n.s] ?? 0) + n.f) % 12];
/** Every other place the same pitch lives (frets 0..15). The mic hears this, not the string. */
export const twins = (n: { s: number; f: number }) => {
  const m = (OPEN[n.s] ?? 0) + n.f;
  return OPEN.map((o, s) => ({ s, f: m - o })).filter((p) => p.s !== n.s && p.f >= 0 && p.f <= 15);
};
/** "Box 1 lick in A": up and back down the A minor pentatonic box at the 5th fret. Two bars of eighths, last slot rests. */
const BOX: [number, number][] = [[5, 5], [5, 8], [4, 5], [4, 7], [3, 5], [3, 7], [2, 5], [2, 7], [1, 5], [1, 8], [2, 7], [2, 5], [3, 7], [3, 5], [4, 7]];
export const BOX_LICK: Riff = { name: 'Box 1 lick in A', bpm: 96, slots: 16, bar: 8, notes: BOX.map(([s, f], t) => ({ s, f, t })) };
/** Finger for a fret in 5th position (index on 5). */
export const finger = (f: number, pos = 5) => f === 0 ? 0 : Math.min(4, Math.max(1, f - pos + 1));
/** Per-note state on the live staff. */
type NoteState = 'todo' | 'now' | 'heard' | 'wrong' | 'missed' | 'played' | /** Not checked: two or more pitches at once. */ 'free';
/** Played fret for a wrong note (shown struck through beside the right one). */
export type Live = Record<number, { st: NoteState; was?: number; fresh?: boolean }>;
/** ASCII tab for a riff, the format users paste: 2 characters a slot, or more when a fret or a bend needs them. */
export function toAscii(r: Riff): string[] {
  const cell = (s: number, t: number) => {
    const n = r.notes.find((x) => x.t === t && x.s === s);
    const m = r.marks?.find((x) => x.t === t && x.s === s);
    return m?.k === 'x' ? 'x' : n ? `${n.f}${m?.k ?? ''}${m?.to ?? ''}` : '';
  };
  // A joining mark may touch the next fret (5h7); two frets side by side would read as one number.
  const need = (c: string) => c.length + (/[hp/\\]$/.test(c) ? 0 : 1);
  const width = Math.max(2, ...[...r.notes, ...(r.marks ?? [])].map((n) => need(cell(n.s, n.t))));
  return STRINGS.map((name, s) => {
    let line = `${name}|`;
    for (let t = 0; t < r.slots; t++) {
      line += cell(s, t).padEnd(width, '-');
      if ((t + 1) % r.bar === 0) line += '|';
    }
    return line;
  });
}
/** Mixed chord + note tab for the song chart toggle: a chord stack on 1 and 3, a walk into the next chord.
 *  Shapes are the open G / Em / C / D grips; the walks are made up. */
const SHAPES: Record<string, (number | null)[]> = {
  G: [3, 0, 0, 0, 2, 3], Em: [0, 0, 0, 2, 2, 0], C: [0, 1, 0, 2, 3, null], D: [2, 3, 2, 0, null, null],
};
function chordBar(chord: string, walk: [number, number][], t0: number): Note[] {
  const st = (t: number) => (SHAPES[chord] ?? []).flatMap((f, s) => (f === null ? [] : [{ s, f, t }]));
  return [...st(t0), ...st(t0 + 4), ...walk.map(([s, f], i) => ({ s, f, t: t0 + 6 + i }))];
}
export const SONG_TAB_ROWS: { sec?: string; from: number; chords: string[]; notes: Note[] }[] = [
  { sec: 'Verse 1', from: 1, chords: ['G', 'G'], notes: [...chordBar('G', [[5, 3], [5, 2]], 0), ...chordBar('G', [[5, 0], [4, 2]], 8)] },
  { from: 3, chords: ['Em', 'Em'], notes: [...chordBar('Em', [[5, 0], [5, 2]], 0), ...chordBar('Em', [[5, 3], [4, 0]], 8)] },
  { from: 5, chords: ['C', 'D'], notes: [...chordBar('C', [[4, 2], [4, 0]], 0), ...chordBar('D', [[4, 0], [4, 2]], 8)] },
  { from: 7, chords: ['G', 'G'], notes: [...chordBar('G', [[5, 3], [5, 2]], 0), ...chordBar('G', [[5, 0], [4, 2]], 8)] },
];
/** The user's riff library (names are the user's own entries). speed/clean = undefined: not played yet. */
export type LibRiff = { name: string; bars: number; bpm: number; speed?: number; clean?: number; best?: number; when?: string; notes: Note[] };
const pent = (seed: number): Note[] => BOX.slice(0, 8).map(([s, f], t) => ({ s: (s + seed) % 6, f: f - 2 + ((t + seed) % 3), t }));
export const LIBRARY: LibRiff[] = [
  { name: 'Sunshine of Your Love: main riff', bars: 2, bpm: 116, speed: 85, clean: 92, when: 'Today', notes: pent(1) },
  { name: 'Box 1 lick in A', bars: 2, bpm: 96, speed: 70, clean: 88, when: 'Today', notes: BOX_LICK.notes.slice(0, 8) },
  { name: 'Smoke on the Water: intro', bars: 4, bpm: 112, speed: 100, clean: 97, when: 'Mon', notes: pent(2) },
  { name: 'Seven Nation Army: main riff', bars: 2, bpm: 124, speed: 75, clean: 90, when: 'Sun', notes: pent(3) },
  { name: 'Chromatic 1-2-3-4', bars: 1, bpm: 80, speed: 95, clean: 81, when: 'Sat', notes: [0, 1, 2, 3, 4, 5, 6, 7].map((t) => ({ s: 5 - Math.floor(t / 4), f: 1 + (t % 4), t })) },
  { name: 'Sunday lick in E', bars: 1, bpm: 90, notes: pent(4) },
];
