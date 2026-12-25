import { countRow } from './count';
import type { Riff } from './model';

/* The count written under pasted tab: where each slot sits in the text, and the line of counts that puts there. */

/** Where a slot sits in the text: the last line of its block, and its character. */
export type Spot = { line: number; col: number; t: number };
/** Six lines of tab: its first column among all the blocks', where its strings start in the line, and its last line. */
export type Block = { offset: number; body: number; line: number };

/**
 * Every note's place, and those of the slots between and after the notes, so the beats nobody plays on show too. A fret
 * of two digits stretches the text, so a slot goes to its nearest character; slots closer than a character show only
 * where they fall on one. `cols` are the notes' columns with the bar lines taken out, and `at` their slots.
 */
export function countSpots({ cols, at, slots, bars, width, blocks }: { cols: readonly number[]; at: (col: number) => number; slots: number; bars: readonly number[]; width: number; blocks: readonly Block[] }): Spot[] {
  const chars = Array.from({ length: width }, (_, c) => c).filter((c) => !bars.includes(c));
  let step = 0;
  return cols.flatMap((c, i) => {
    const t = at(c);
    const next = cols[i + 1];
    const until = next === undefined ? slots : at(next);
    // After the last note the text runs on as it did between the two before it.
    if (next !== undefined && until > t) step = (next - c) / (until - t);
    return Array.from({ length: step ? Math.max(1, until - t) : 1 }, (_, k) => ({ c: step >= 1 ? c + Math.round(k * step) : c + k * step, t: t + k })).flatMap((x) => {
      const col = chars[x.c];
      const block = col === undefined ? undefined : blocks.findLast((b) => b.offset <= col);
      return col === undefined || !block ? [] : [{ line: block.line, col: block.body + col - block.offset, t: x.t }];
    });
  });
}

/** The count under each block of the text, by line: only where that line is free, since many tabs come with their own. */
export function countLines(riff: Riff | null, onsets: readonly Spot[], lines: readonly string[]): Map<number, string> {
  const out = new Map<number, string>();
  if (!riff) return out;
  const counts = countRow(riff);
  const said = onsets.flatMap((o) => (counts[o.t]?.text ? [{ ...o, text: counts[o.t]?.text ?? '' }] : [])).sort((a, b) => a.line - b.line || a.col - b.col);
  for (const [i, { line, col, text }] of said.entries()) {
    if (lines[line + 1]?.trim()) continue;
    const row = out.get(line + 1) ?? '';
    const next = said[i + 1];
    // "trip" and "let" shrink to their first letter where the notes are typed too close for the word.
    const word = next?.line === line && next.col <= col + text.length && /^[a-z]/.test(text) ? text.charAt(0) : text;
    // A word too long for the gap before it is left out rather than pushed along, off its note.
    if (col >= row.length) out.set(line + 1, row.padEnd(col) + word);
  }
  return out;
}
