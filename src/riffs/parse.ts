import { timeColumns } from './barTimes';
import { countSpots, type Block, type Spot } from './countLines';
import type { Mark, Note, Riff } from './model';

/*
 * Reads pasted ASCII tab into a Riff. Accepts the standard six lines in either order (high e first,
 * the common one, or low E first), with or without string names, with or without bar lines. Frets
 * of two digits take two characters. A column's position is its time (barTimes.ts): notes that start
 * in the same column are a chord stack.
 * Anything the parser can't read is pinned to a line and character, so the editor can underline it.
 */

export type ParseError = {
  /** 0-based line in the pasted text, or null when the problem is the whole paste. */
  line: number | null;
  /** 0-based character in that line, or null. */
  col: number | null;
  kind: 'empty' | 'bass' | 'seven' | 'lines' | 'char' | 'ragged' | 'no-notes';
  message: string;
  /** Where a bad character sits on the staff (string, slot), so the preview can mark it. Char problems only. */
  at?: { s: number; t: number };
};

export type ParseResult = { ok: true; riff: Riff; order: 'high-first' | 'low-first'; onsets: Spot[] } | { ok: false; error: ParseError };

/** Characters that mark a technique, and what each is drawn as. */
const TECHNIQUE: Record<string, Mark['k']> = { h: 'h', p: 'p', '/': '/', s: '/', '\\': '\\', b: 'b', '^': 'b', '~': '~', v: '~' };
/** Release, ghost brackets and repeat dots: read past. */
const IGNORED = new Set(['r', '(', ')', '.', '*']);
/** The usual paste damage, named so the error can say what it is. */
const LOOKALIKES: Record<string, string> = {
  '–': 'a long dash (–). Tab uses the plain hyphen (-)',
  '—': 'a long dash (—). Tab uses the plain hyphen (-)',
  '−': 'a minus sign (−). Tab uses the plain hyphen (-)',
  '\t': 'a tab character. Use spaces or hyphens',
  '¦': 'a broken bar (¦). Bar lines use |',
};

/**
 * A tab line: dashes running through it; a named string of frets and hyphens (`E|0-0-2-0`); or one whose notes are all
 * joined (`D|5h7p5h7p|`), which leaves no room for a hyphen. Prose, chord names and blank lines around the tab are skipped.
 */
const isTabLine = (l: string) => /-{3,}/.test(l) || /\|.*-.*\|/.test(l) || /^\s*[A-Ga-g][#b]?\s*[|:](?=.*\d)(?=.*-)[-\s\dhpsbrvxX/\\^~().*|]+$/.test(l) || /^\s*[A-Ga-g][#b]?\s*[|:](?=.*\d)[\dhpsbrvxX/\\^~().*|]+\|$/.test(l);

/** The string name before the first bar line, e.g. "e|", "E |", "B:". Empty when there is none. */
function labelOf(l: string): { name: string; body: number } {
  const m = /^\s*([A-Ga-g][#b]?)\s*[|:]/.exec(l);
  if (m) return { name: m[1] ?? '', body: m[0].length };
  const bar = /^\s*\|/.exec(l);
  return { name: '', body: bar ? bar[0].length : l.length - l.trimStart().length };
}

const fail = (error: ParseError): ParseResult => ({ ok: false, error });

/** `hint`: slots in a bar of the song or riff the tab is for, which settles how a sparse bar is counted. */
export function parseTab(text: string, name = '', hint?: number): ParseResult {
  const rows = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l, i) => ({ l: l.replace(/\s+$/, ''), i }))
    .filter((r) => isTabLine(r.l));
  const top = rows[0];
  if (!top) return fail({ line: null, col: null, kind: 'empty', message: 'No tab found. Paste six lines, one per string.' });
  // A run of tab lines is one system; several systems (a long riff wrapped) stack in sixes.
  const n = rows.length;
  if (n % 6 !== 0) {
    if (n === 4) return fail({ line: top.i, col: null, kind: 'bass', message: `This looks like bass tab (4 strings). Riffs need guitar tab: six lines, one per string.` });
    if (n === 7) return fail({ line: top.i, col: null, kind: 'seven', message: 'This looks like 7-string tab. Riffs need six-string tab in standard tuning.' });
    return fail({ line: top.i, col: null, kind: 'lines', message: `Found ${n} ${n === 1 ? 'line' : 'lines'} of tab. Guitar tab has six, one per string.` });
  }

  /**
   * Note starts in columns of all systems laid end to end, where each system starts, and the bar lines (read off
   * each system's first line). A muted string (x) takes time like a note but has no fret.
   */
  const onsets: { col: number; s: number; f: number | null }[] = [];
  const techniques: { col: number; s: number; k: Mark['k']; to?: number }[] = [];
  const starts: number[] = [];
  const blocks: Block[] = [];
  const bars: number[] = [];
  const seconds: number[] = [];
  let offset = 0;
  let order: 'high-first' | 'low-first' = 'high-first';
  // The first bad character. Reading carries on past it, so its column can be timed against the notes around it.
  let bad: { error: ParseError; s: number; col: number } | null = null;

  for (let sys = 0; sys < n / 6; sys++) {
    const lines = rows.slice(sys * 6, sys * 6 + 6).map((r) => ({ ...r, ...labelOf(r.l) }));
    const names = lines.map((x) => x.name);
    // Low first only when the names say so: E A D G B e. Unnamed tab is high first, the standard.
    const low = names[0] === 'E' && (names[5] === 'e' || names[1] === 'A');
    if (sys === 0) order = low ? 'low-first' : 'high-first';
    else if ((order === 'low-first') !== low && names.some(Boolean)) {
      if (bad) break;
      return fail({ line: lines[0]?.i ?? top.i, col: 0, kind: 'lines', message: 'This block is in the other string order from the first one.' });
    }
    // Bodies line up after the longest label, so a missing name on one line doesn't shift its times.
    const start = Math.max(...lines.map((x) => x.body));
    let width = 0;
    starts.push(offset);
    blocks.push({ offset, body: start, line: lines[5]?.i ?? top.i });
    for (const [k, { l, i, body: at }] of lines.entries()) {
      const s = low ? 5 - k : k;
      const body = l.slice(at);
      const pad = start - at;
      width = Math.max(width, body.length + pad);
      // The column of the note a technique mark belongs to: the last one on this string.
      let held: number | null = null;
      for (const [c, ch] of [...body].entries()) {
        if (ch === '-' || ch === ' ' || IGNORED.has(ch)) continue;
        const col = offset + pad + c;
        if (ch === '|') {
          if (k === 0) bars.push(col);
          continue;
        }
        if (ch === 'x' || ch === 'X') {
          onsets.push({ col, s, f: null });
          techniques.push({ col, s, k: 'x' });
          held = null;
          continue;
        }
        const technique = TECHNIQUE[ch];
        if (technique) {
          const to = technique === 'b' ? /^\(?([0-9]{1,2})/.exec(body.slice(c + 1))?.[1] : undefined;
          // One mark a note (`7~~~` is one vibrato); a mark with no note before it has nothing to sit on.
          if (held !== null && !techniques.some((m) => m.col === held && m.s === s)) techniques.push({ col: held, s, k: technique, ...(to ? { to: Number(to) } : {}) });
          continue;
        }
        if (/[0-9]/.test(ch)) {
          // A fret of two digits is one note, read from its first digit.
          if (/[0-9]/.test(body.charAt(c - 1))) {
            seconds.push(col);
            continue;
          }
          // The fret after a bend or its release says how far the string is pushed; it isn't fretted.
          if (held !== null && /[br^]\(?$/.test(body.slice(0, c))) continue;
          const digits = /^[0-9]+/.exec(body.slice(c))?.[0] ?? ch;
          const f = Number(digits);
          if (digits.length > 2 || f > 24) {
            bad ??= { error: { line: i, col: at + c, kind: 'char', message: `Fret ${digits} is past the 24th. Two frets in a row need a hyphen between them.` }, s, col };
            continue;
          }
          held = col;
          onsets.push({ col, s, f });
          continue;
        }
        const named = LOOKALIKES[ch];
        bad ??= { error: { line: i, col: at + c, kind: 'char', message: named ? `${cap(named)}.` : `"${ch}" isn't tab. Use frets, hyphens and bar lines.` }, s, col };
      }
    }
    offset += width;
  }

  const noNotes: ParseError = { line: top.i, col: null, kind: 'no-notes', message: 'The tab has no notes yet.' };
  if (onsets.length === 0) return fail(bad?.error ?? noNotes);
  // A bar line takes a character but no time: drop those columns before measuring.
  const squeeze = (c: number) => c - bars.filter((b) => b < c).length;
  const columns = (xs: readonly number[]) => [...new Set(xs.map(squeeze))].sort((a, b) => a - b);
  const cols = columns(onsets.map((o) => o.col));
  const extra = columns(seconds).filter((c) => !cols.includes(c));
  const { bar, at } = timeColumns({ onsets: cols, extra, edges: bars.length ? columns([...starts, ...bars, offset]) : [], hint });
  const time = (col: number) => at(squeeze(col));
  if (bad) return fail({ ...bad.error, at: { s: bad.s, t: time(bad.col) } });
  const byTime = (a: { s: number; t: number }, b: { s: number; t: number }) => a.t - b.t || a.s - b.s;
  const notes: Note[] = onsets.flatMap((o) => (o.f === null ? [] : [{ s: o.s, f: o.f, t: time(o.col) }])).sort(byTime);
  if (notes.length === 0) return fail(noNotes);
  const marks: Mark[] = techniques.map(({ col, ...m }) => ({ ...m, t: time(col) })).sort(byTime);
  const last = Math.max(...[...notes, ...marks].map((x) => x.t));
  const slots = Math.ceil((last + 1) / bar) * bar;
  return { ok: true, order, onsets: countSpots({ cols, at, slots, bars, width: offset, blocks }), riff: { name, bpm: 80, slots, bar, notes, ...(marks.length ? { marks } : {}) } };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
