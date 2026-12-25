import type { UserRiff } from '../store/db';
import { RAMP } from './follow';
import { beatIn, countRow } from './count';
import type { Mark, Note } from './model';

/*
 * The riff editor's state as pure steps: the tap grid's caret, stacks and undo, the paste fixes the
 * parser names, and the record a save writes. Tapped riffs are eighths in bars of eight, or in the
 * song's own bars when the tab is for one.
 */

export const GRID_BAR = 8;
export type Grid = {
  notes: Note[];
  marks: Mark[];
  /** Slots in a bar. */
  bar: number;
  /** Slots in a beat. */
  beat: number;
  /** Slot the next tap lands on. */
  caret: number;
  /** Slot of the last tap: Stack adds to it instead of moving on. */
  last: number | null;
  stack: boolean;
  /** How far a tap moves the caret on, in slots. */
  len: number;
  undo: { notes: Note[]; marks: Mark[]; caret: number; last: number | null }[];
};

/**
 * `bar`: the notes' slots per bar. `onto`: the song's, which a coarser tab (quarters) is spread onto so its eighths can
 * be tapped. A riff with no song keeps its own slots, because its tempo counts them.
 */
export function gridOf(from: readonly Note[], bar = GRID_BAR, fromMarks: readonly Mark[] = [], onto = bar, beat = beatIn({ bar })): Grid {
  const by = onto % bar === 0 ? onto / bar : 1;
  const spread = <T extends { t: number }>(xs: readonly T[]) => xs.map((x) => ({ ...x, t: x.t * by }));
  const notes = spread(from);
  const end = notes.length ? Math.max(...notes.map((n) => n.t)) : null;
  const half = Math.max(1, Math.floor((beat * by) / 2));
  return { notes, marks: spread(fromMarks), bar: bar * by, beat: beat * by, caret: end === null ? 0 : end + half, last: end, stack: false, len: half, undo: [] };
}

/** The slots around the caret that have a count: a finely cut bar has slots between them that nothing is played on. */
const counted = (g: Grid, to: number) => countRow({ ...g, slots: Math.max(gridSlots(g), to + 1) + g.bar }).flatMap((c, t) => (c.text ? [t] : []));
/** The counted slot nearest to where the staff was tapped. */
export const nearest = (g: Grid, t: number) => counted(g, t).reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a), 0);
/** The next count after the caret, or the one before it. */
export function stepCaret(g: Grid, by: 1 | -1): Grid {
  const at = counted(g, g.caret).filter((t) => (by > 0 ? t > g.caret : t < g.caret));
  return moveTo(g, (by > 0 ? at[0] : at.at(-1)) ?? g.caret);
}

const keep = (g: Grid) => [...g.undo, { notes: g.notes, marks: g.marks, caret: g.caret, last: g.last }];

/** A tapped fret: at the caret, in place of what was there; or, while Stack is on, beside the last tap's notes on other strings. */
export function tap(g: Grid, s: number, f: number): Grid {
  const t = g.stack && g.last !== null ? g.last : g.caret;
  const stays = (n: { s: number; t: number }) => n.t !== t || (g.stack && n.s !== s);
  const notes = [...g.notes.filter(stays), { s, f, t }].sort((a, b) => a.t - b.t || a.s - b.s);
  // A new fret is a new note: how the old one was played goes with it.
  const marks = g.marks.filter(stays);
  return { ...g, notes, marks, caret: g.stack && g.last !== null ? g.caret : t + g.len, last: t, undo: keep(g) };
}

export const rest = (g: Grid): Grid => ({ ...g, caret: g.caret + g.len, last: null, undo: keep(g) });

/** Puts the caret on a slot, to fix what's there. Not an edit, so Undo doesn't step through it. */
export const moveTo = (g: Grid, t: number): Grid => ({ ...g, caret: Math.max(0, t), last: null });

/** Empties the caret's slot, and stays on it for the right note. */
export function clear(g: Grid): Grid {
  const off = (n: { t: number }) => n.t !== g.caret;
  return { ...g, notes: g.notes.filter(off), marks: g.marks.filter(off), last: null, undo: keep(g) };
}

export function undo(g: Grid): Grid {
  const prev = g.undo.at(-1);
  return prev ? { ...g, ...prev, undo: g.undo.slice(0, -1) } : g;
}

type Written = Pick<Grid, 'notes' | 'marks' | 'bar'>;
const wholeBars = (g: Written, least: number) => Math.ceil(Math.max(least, ...[...g.notes, ...g.marks].map((x) => x.t + 1)) / g.bar) * g.bar;
/** Whole bars, as far as something is written: what a save keeps. */
export const writtenSlots = (g: Written) => wholeBars(g, 1);
/** Whole bars, enough to show the caret too. */
export const gridSlots = (g: Written & Pick<Grid, 'caret'>) => wholeBars(g, g.caret + 1);

/** What the parser's lookalike errors can be fixed to, one character for one. */
const FIXES: Record<string, string> = { '–': '-', '—': '-', '−': '-', '\t': '-', '¦': '|' };

/** The text with the bad character swapped for the one tab means, or null when there's no sure fix. */
export function fixAt(text: string, line: number, col: number): string | null {
  const bad = text.replace(/\r\n?/g, '\n').split('\n')[line]?.charAt(col) ?? '';
  const to = FIXES[bad];
  // Paste damage comes in runs: every copy of the same character is the same mistake.
  return to === undefined ? null : text.split(bad).join(to);
}

export const BPM = { min: 40, max: 300 } as const;
/** What a riff's own tempo can be set to, in beats a minute. */
export const TEMPO = { min: 30, max: 240, start: 80, step: 5 } as const;

/** The stored record: a new riff starts at the ramp's start; an edited one keeps its reached speed and history. */
export function riffRecord(d: { name: string; bpm: number; notes: Note[]; marks?: Mark[]; slots: number; bar: number; beat?: number; songId?: string }, saved: UserRiff | undefined, now = Date.now()): UserRiff {
  const record: UserRiff = {
    ...(saved ?? { speed: RAMP.start }),
    id: saved?.id ?? `riff-${crypto.randomUUID().slice(0, 8)}`,
    name: d.name.trim(),
    bpm: d.bpm,
    notes: d.notes,
    slots: d.slots,
    bar: d.bar,
    beat: beatIn(d),
    ...(d.songId ? { songId: d.songId } : { tempo: d.bpm / beatIn(d) }),
    updatedAt: now,
  };
  // An edit that took the last mark away must not keep the saved ones.
  if (d.marks?.length) record.marks = d.marks;
  else delete record.marks;
  return record;
}
