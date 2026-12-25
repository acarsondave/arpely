import { noteName, STRINGS } from './finderQuiz';

/* Scales: a scale played up and/or down one position, graded by note in order. Pitch can't tell
   which string a note was played on, so the grade is by note and the neck shows the suggested position. */

export type ScaleId = 'major' | 'minpent' | 'minor';
export type Key = 'C' | 'D' | 'E' | 'G' | 'A';

export const SCALES: readonly { id: ScaleId; label: string; name: string; steps: readonly number[] }[] = [
  { id: 'major', label: 'Major', name: 'major', steps: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'minpent', label: 'Minor pent.', name: 'minor pentatonic', steps: [0, 3, 5, 7, 10] },
  { id: 'minor', label: 'Minor', name: 'minor', steps: [0, 2, 3, 5, 7, 8, 10] },
];
export const KEYS: readonly Key[] = ['C', 'D', 'E', 'G', 'A'];
const KEY_PC: Record<Key, number> = { C: 0, D: 2, E: 4, G: 7, A: 9 };
export const POSITIONS = [1, 2, 3, 4, 5] as const;
/** The click's first tempo, one note to a beat; the metronome's rules move it from there. */
export const SCALE_BPM = 80;

export type ScaleConfig = { scale: ScaleId; key: Key; position: number; up: boolean; down: boolean; click: boolean };
export const SCALE_START: ScaleConfig = { scale: 'minpent', key: 'A', position: 1, up: true, down: false, click: true };

/** A kept or handed-over setup, read back; anything malformed opens on the start. */
export function asScaleConfig(v: unknown): ScaleConfig {
  if (!v || typeof v !== 'object') return SCALE_START;
  const c = v as Record<string, unknown>;
  const ok =
    SCALES.some((s) => s.id === c.scale) &&
    KEYS.includes(c.key as Key) &&
    POSITIONS.includes(c.position as 1) &&
    typeof c.up === 'boolean' &&
    typeof c.down === 'boolean' &&
    (c.up || c.down) &&
    typeof c.click === 'boolean';
  return ok ? { scale: c.scale as ScaleId, key: c.key as Key, position: c.position as number, up: c.up as boolean, down: c.down as boolean, click: c.click as boolean } : SCALE_START;
}

const scaleOf = (id: ScaleId) => SCALES.find((s) => s.id === id) ?? (SCALES[0] as (typeof SCALES)[number]);
export const scaleName = (c: Pick<ScaleConfig, 'scale' | 'key'>) => `${c.key} ${scaleOf(c.scale).name}`;

/** A note of the run: where on the neck it's suggested (string 0 is high e, as STRINGS), and its pitch. */
export type Spot = { s: number; f: number; midi: number };
const LOW_E = 5;
const openMidi = (s: number) => (STRINGS[s] as { midi: number }).midi;

/**
 * The scale in one position, low to high. The box starts at the position's scale degree on the low E
 * string and spans four frets; each next note goes on this string or the next one, in the box first,
 * then a one-fret stretch either side (the major and minor shapes need one).
 */
export function positionRun(c: Pick<ScaleConfig, 'scale' | 'key' | 'position'>): { spots: Spot[]; lo: number } {
  const { steps } = scaleOf(c.scale);
  const pcs = steps.map((d) => (KEY_PC[c.key] + d) % 12);
  const lo = ((pcs[(c.position - 1) % pcs.length] as number) - (openMidi(LOW_E) % 12) + 24) % 12;
  const spots: Spot[] = [{ s: LOW_E, f: lo, midi: openMidi(LOW_E) + lo }];
  const fits = (f: number, stretch: boolean) => (stretch ? (f === lo - 1 && f >= 0) || f === lo + 4 : f >= lo && f <= lo + 3);
  for (;;) {
    const last = spots[spots.length - 1] as Spot;
    let midi = last.midi + 1;
    while (!pcs.includes(midi % 12)) midi++;
    const place = (s: number, stretch: boolean): Spot | null => (s >= 0 && fits(midi - openMidi(s), stretch) ? { s, f: midi - openMidi(s), midi } : null);
    const spot = place(last.s, false) ?? place(last.s - 1, false) ?? place(last.s - 1, true) ?? place(last.s, true);
    if (!spot) return { spots, lo };
    spots.push(spot);
  }
}

/** The notes in the order asked: up, down, or up then back down without playing the top twice. */
export function scaleSequence(c: ScaleConfig): { seq: Spot[]; upLength: number; lo: number } {
  const { spots, lo } = positionRun(c);
  const down = [...spots].reverse();
  if (c.up && c.down) return { seq: [...spots, ...down.slice(1)], upLength: spots.length, lo };
  return c.up ? { seq: spots, upLength: spots.length, lo } : { seq: down, upLength: 0, lo };
}

/** Each note of a pass: not yet, got (clean, or after a wrong note), or passed over. */
export type Mark = 'todo' | 'ok' | 'late' | 'skip';
/** A pass through the run: the note asked next, each note's mark and when it was heard (seconds), and the last
    pass's top note while it may still ring into this one's first. */
export type Pass = { at: number; marks: Mark[]; times: (number | null)[]; wrongAt: number | null; ringing?: number };
export const freshPass = (n: number): Pass => ({ at: 0, marks: Array<Mark>(n).fill('todo'), times: Array<number | null>(n).fill(null), wrongAt: null });

/** How far ahead a heard note may jump: one or two notes skipped is a slip, more is a wrong note. */
const SKIP_AHEAD = 2;

export type Heard = { kind: 'ok'; pass: Pass } | { kind: 'skip'; pass: Pass; skipped: number[] } | { kind: 'wrong'; pass: Pass; heard: number };

/**
 * One heard note against the pass. The note asked is credited; a note one or two ahead credits that
 * one and marks the ones between as skipped; anything else is a wrong note, and the run waits on the
 * same note (got after it, it counts as played but not clean). Nothing restarts the pass.
 */
export function hear(seq: readonly Spot[], pass: Pass, midi: number, t: number): Heard {
  // A double pick, or the same note picked up again as it rings, is not a wrong note. At a pass's first note
  // that's the last pass's top note (Up only loops top to root); the very first pass has none, so a stray is marked.
  const before = pass.at > 0 ? seq[pass.at - 1]?.midi : pass.ringing;
  if (before === midi && seq[pass.at]?.midi !== midi) return { kind: 'ok', pass };
  const ahead = seq.slice(pass.at, pass.at + SKIP_AHEAD + 1).findIndex((x) => x.midi === midi);
  if (ahead < 0) return { kind: 'wrong', pass: { ...pass, wrongAt: pass.at }, heard: midi };
  const to = pass.at + ahead;
  const marks = [...pass.marks];
  const times = [...pass.times];
  const skipped: number[] = [];
  for (let i = pass.at; i < to; i++) {
    marks[i] = 'skip';
    skipped.push(i);
  }
  marks[to] = ahead === 0 && pass.wrongAt === to ? 'late' : 'ok';
  times[to] = t;
  const next = { at: to + 1, marks, times, wrongAt: null };
  return skipped.length ? { kind: 'skip', pass: next, skipped } : { kind: 'ok', pass: next };
}

/**
 * The pass after a finished one. Up then down ends on the root it starts from, and a player looping
 * the scale plays that root once, so it's credited as the next pass's first note at the same time.
 */
export function nextPass(seq: readonly Spot[], done: Pass): Pass {
  const n = seq.length;
  const p = { ...freshPass(n), ringing: seq[n - 1]?.midi };
  if (n < 2 || seq[0]?.midi !== seq[n - 1]?.midi) return p;
  p.marks[0] = done.marks[n - 1] ?? 'ok';
  p.times[0] = done.times[n - 1] ?? null;
  return { ...p, at: 1 };
}

export const cleanOf = (p: Pass) => p.marks.filter((m) => m === 'ok').length;

/** The gaps between notes heard one after the other, in seconds; a skip breaks the chain. */
export function gapsOf(p: Pass): number[] {
  const out: number[] = [];
  for (let i = 1; i < p.times.length; i++) {
    const a = p.times[i - 1];
    const b = p.times[i];
    if (a != null && b != null) out.push(b - a);
  }
  return out;
}

/** Timing evenness in percent: 100 is every gap the same; null with under two gaps. */
export function evenness(gaps: readonly number[]): number | null {
  if (gaps.length < 2) return null;
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const sd = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length);
  return Math.round(Math.max(0, Math.min(1, 1 - sd / mean)) * 100);
}

/** The played tempo, one note to a beat, from the median gap; null with no gaps. */
export function playedBpm(gaps: readonly number[]): number | null {
  if (!gaps.length) return null;
  const sorted = [...gaps].sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length / 2)] as number;
  return mid > 0 ? Math.round(60 / mid) : null;
}

export const spotName = (x: Spot) => noteName(x.midi);
/** Screen readers say the sharp sign unevenly, so spoken text spells it. */
export const spoken = (text: string) => text.replaceAll('♯', ' sharp');
export const isRoot = (c: Pick<ScaleConfig, 'key'>, midi: number) => midi % 12 === KEY_PC[c.key];
