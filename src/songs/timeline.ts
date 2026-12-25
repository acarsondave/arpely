import type { Bar, Song } from '../plan/songs';

/**
 * The chart's own clock, as plain arithmetic: where a position in seconds falls in the song, and where
 * each section starts. Positions are song seconds, the time on the record at full tempo, so the
 * scrubber reads the same at any pace; pace only changes how fast the clock moves through them.
 */

export type ChartBar = Bar & {
  /** 0-based, across the whole song. */
  index: number;
  section: number;
  /** 1-based within its section, as the chart labels rows. */
  inSection: number;
};

export type Timeline = {
  bars: ChartBar[];
  /** Index of each section's first bar. */
  starts: number[];
  barSeconds: number;
  total: number;
};

export function timeline(song: Song): Timeline {
  const bars: ChartBar[] = [];
  const starts: number[] = [];
  song.sections.forEach((sec, section) => {
    starts.push(bars.length);
    sec.bars.forEach((bar, k) => bars.push({ ...bar, index: bars.length, section, inSection: k + 1 }));
  });
  const barSeconds = (60 / song.bpm) * song.beatsPerBar;
  return { bars, starts, barSeconds, total: bars.length * barSeconds };
}

export const timeOfBar = (t: Timeline, bar: number) => bar * t.barSeconds;

/** The bar under a position; the end of the song stays on the last bar. */
export const barAt = (t: Timeline, pos: number) => Math.max(0, Math.min(t.bars.length - 1, Math.floor(pos / t.barSeconds + 1e-9)));

/** 0 to 1 through the bar under a position; drives the strum strip. */
export function inBar(t: Timeline, pos: number) {
  const f = pos / t.barSeconds - barAt(t, pos);
  return Math.max(0, Math.min(1, f));
}

export const sectionAt = (t: Timeline, pos: number) => t.bars[barAt(t, pos)]?.section ?? 0;

export function sectionSpan(t: Timeline, section: number) {
  const from = timeOfBar(t, t.starts[section] ?? 0);
  const next = t.starts[section + 1];
  return { from, to: next === undefined ? t.total : timeOfBar(t, next) };
}

/**
 * Moves the clock on by `dt` real seconds at `pace`. With `loop` on, crossing the end of the section
 * the position is in wraps back to its first bar, carrying the overshoot so a late frame doesn't drift
 * the loop. Without it the clock stops at the end of the song (`ended`).
 */
export function advance(t: Timeline, pos: number, dt: number, pace: number, loop: boolean) {
  const next = pos + dt * pace;
  if (loop) {
    const { from, to } = sectionSpan(t, sectionAt(t, pos));
    if (next >= to) return { pos: from + ((next - to) % (to - from)), ended: false };
  }
  if (next >= t.total) return { pos: t.total, ended: true };
  return { pos: next, ended: false };
}

/**
 * Previous section, the way a player's skip-back works: more than a bar into a section goes back to its
 * start, so a fumbled entry can be retaken; at its start it goes to the section before.
 */
export function prevSection(t: Timeline, pos: number) {
  const s = sectionAt(t, pos);
  const { from } = sectionSpan(t, s);
  if (pos - from > t.barSeconds) return from;
  return sectionSpan(t, Math.max(0, s - 1)).from;
}

/** Next section's start; from the last section, the end of the song. */
export function nextSection(t: Timeline, pos: number) {
  const s = sectionAt(t, pos);
  return s + 1 < t.starts.length ? sectionSpan(t, s + 1).from : t.total;
}

/** A seek lands on the downbeat it falls in, so a scrub never starts the chart mid-bar. */
export const seekTo = (t: Timeline, pos: number) => timeOfBar(t, barAt(t, Math.max(0, Math.min(t.total, pos))));

/** 2:05 style, as the scrubber and the outline print time. */
export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** One printed line of the chart: up to `perRow` bars of one section. A section never shares a line. */
export type ChartLine = { section: number; first: boolean; bars: ChartBar[] };

/** The chart as lines: 4 bars a line on a phone, 8 (one phrase) on desktop. */
export function chartLines(t: Timeline, perRow: number): ChartLine[] {
  const lines: ChartLine[] = [];
  t.starts.forEach((start, section) => {
    const end = t.starts[section + 1] ?? t.bars.length;
    for (let i = start; i < end; i += perRow) lines.push({ section, first: i === start, bars: t.bars.slice(i, Math.min(end, i + perRow)) });
  });
  return lines;
}

/** The line holding a bar. */
export const lineOf = (lines: readonly ChartLine[], bar: number) => Math.max(0, lines.findIndex((l) => l.bars.some((b) => b.index === bar)));
