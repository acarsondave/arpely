/*
 * What time each column of a pasted tab stands for. Typed bars are uneven: a spare hyphen after the bar line
 * (`|-0-1-2-3-|`), none before the next one (`0-1-2-3|`), a fret of two digits that pushes the rest along. So each
 * bar is read on its own, and the reading that fits every note in the most bars wins. A slot is only ever a whole
 * number of characters, because rounding a stretched bar is how two notes land on one slot.
 */

/** The columns of a tab, with no width left for its bar lines. */
type Columns = {
  /** Where notes and muted strings start, in order, each once. */
  onsets: readonly number[];
  /** Columns that only hold the second digit of a fret. */
  extra: readonly number[];
  /** Where bars start and end; empty when the tab draws no bar lines. */
  edges: readonly number[];
  /** Slots in a bar of the song or riff this is for, when that's known. */
  hint?: number;
};
type Timing = { bar: number; at: (col: number) => number };

const DEFAULT_BAR = 8;
/** Bars that music is counted in; a tie goes to one of these. */
const USUAL_BARS = new Set([2, 3, 4, 6, 8, 12, 16, 24]);
/** The widest slot worth trying, in characters. */
const MAX_UNIT = 16;
/** What a bar costs when nothing fits it: more than any other reading of it. */
const MISFIT = 5;

type Bar = { from: number; to: number; onsets: number[]; extra: number[] };
/** A way to read one bar. `at` takes a column counted from the bar's start. */
type Reading = { cost: number; at: (col: number) => number };

const before = (xs: readonly number[], c: number) => xs.filter((x) => x < c).length;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** The slot counts a bar can hold with slots `unit` wide: hyphens left over at the end carry no time. */
function countsIn(width: number, unit: number, least: number): { n: number; cost: number }[] {
  const [whole, over] = [Math.floor(width / unit), width % unit];
  const out = [{ n: whole, cost: over === 0 ? 0 : over <= 2 ? over / 10 : Infinity }];
  if (over && over === unit - 1) out.push({ n: whole + 1, cost: 0.1 });
  if (over === 0 && unit <= 2) out.push({ n: whole - 1, cost: 0.6 });
  return out.filter((x) => x.n >= least && x.n > 0 && x.cost < Infinity);
}

/** Every way a bar's notes sit on slots `unit` wide, with the bar's own number of slots. */
function fits(b: Bar, unit: number): { n: number; cost: number; slot: (col: number) => number }[] {
  return (b.extra.length ? [false, true] : [false]).flatMap((drop) => {
    const place = (c: number) => (drop ? c - before(b.extra, c) : c);
    const cols = b.onsets.map(place);
    const width = place(b.to - b.from);
    return [0, 1, 2].flatMap((lead) => {
      if (cols.some((c) => c < lead || (c - lead) % unit)) return [];
      const least = cols.length ? ((cols.at(-1) ?? 0) - lead) / unit + 1 : 1;
      const slot = (c: number) => Math.max(0, Math.round((place(c) - lead) / unit));
      return countsIn(width - lead, unit, least).map(({ n, cost }) => ({ n, slot, cost: cost + (lead === 2 ? 0.3 : 0) + (drop ? 0.05 : 0) }));
    });
  });
}

/** For a bar no slot width fits: notes keep their order and rough place, and never share a slot. */
function squash(b: Bar, bar: number): Reading {
  const place = (c: number) => c - before(b.extra, c);
  const lead = Math.min(1, b.onsets[0] ?? 0);
  const rough = (c: number) => Math.max(0, Math.min(bar - 1, Math.round(((place(c) - lead) / (place(b.to - b.from) - lead)) * bar)));
  const slots: number[] = [];
  for (const [i, c] of b.onsets.entries()) slots.push(Math.min(bar - (b.onsets.length - i), Math.max(rough(c), (slots.at(-1) ?? -1) + 1)));
  return { cost: b.onsets.length > bar ? Infinity : MISFIT, at: (c) => slots[b.onsets.indexOf(c)] ?? rough(c) };
}

function readBar(b: Bar, unit: number, bar: number, end: 'first' | 'last' | null): Reading {
  let best = squash(b, bar);
  for (const { n, cost, slot } of fits(b, unit)) {
    let r: Reading | null = null;
    if (n === bar) r = { cost, at: slot };
    // A short bar at either end is part of a bar, not a slower one: a pickup leads into the next downbeat.
    else if (end) r = n < bar ? { cost: cost + 0.4, at: end === 'first' ? (c) => bar - n + slot(c) : slot } : null;
    else if (bar % n === 0) r = { cost: cost + 0.1, at: (c) => slot(c) * (bar / n) };
    if (r && r.cost < best.cost) best = r;
  }
  return best;
}

export function timeColumns({ onsets, extra, edges, hint }: Columns): Timing {
  if (!edges.length) return timeWithoutBars(onsets, extra, hint);
  const lines = [...new Set(edges)].sort((a, b) => a - b);
  const bars: Bar[] = lines.slice(1).flatMap((to, i) => {
    const from = lines[i] ?? 0;
    const inside = (xs: readonly number[]) => xs.filter((c) => c >= from && c < to).map((c) => c - from);
    const b = { from, to, onsets: inside(onsets), extra: inside(extra) };
    // A stray hyphen or two after a line's last bar isn't a bar.
    return b.onsets.length || to - from > 2 ? [b] : [];
  });
  const most = Math.max(...bars.map((b) => b.onsets.length));

  let best: { score: number; bar: number; readings: Reading[] } | null = null;
  for (let unit = MAX_UNIT; unit >= 1; unit--) {
    const sizes = bars.map((b) => Math.floor((b.to - b.from) / unit));
    const usual = [...sizes].sort((a, b) => a - b)[Math.floor(sizes.length / 2)] ?? DEFAULT_BAR;
    const end = (i: number) => ((sizes[i] ?? 0) >= usual ? null : i === 0 ? 'first' : i === bars.length - 1 ? 'last' : null);
    const counts = new Set(bars.flatMap((b) => (b.onsets.length ? fits(b, unit).map((f) => f.n) : [])));
    const tries = new Set([...counts].flatMap((n) => [n, n * 2, n * 3]).concat([1, 2, 3].map((k) => k * (hint ?? DEFAULT_BAR)), most));
    for (const bar of tries) {
      const readings = bars.map((b, i) => (b.onsets.length ? readBar(b, unit, bar, end(i)) : { cost: 0, at: () => 0 }));
      const cost = readings.reduce((sum, r) => sum + r.cost, 0) / bars.length;
      const score = cost + (readings.some((r) => r.cost >= MISFIT) ? 1 : 0) + (unit === 1 ? 1 : 0) + unlikely(bar, hint);
      if (!best || score < best.score - 1e-9) best = { score, bar, readings };
    }
  }

  const { bar, readings } = best ?? { bar: hint ?? DEFAULT_BAR, readings: [] };
  // Lines only at the two ends frame the tab; they don't make a riff of several bars one long bar.
  // And no music is counted in bars of 22: those lines were typed at uneven widths.
  if (bar !== hint && (bars.length === 1 ? bar > 16 || !USUAL_BARS.has(bar) : bar > 16 && bar % 4 > 0)) return timeWithoutBars(onsets, extra, hint);
  return {
    bar,
    at: (col) => {
      const found = bars.findIndex((b) => col < b.to);
      const i = found < 0 ? bars.length - 1 : found;
      return i * bar + (readings[i]?.at(col - (bars[i]?.from ?? 0)) ?? 0);
    },
  };
}

/** How odd it would be for this tab to have bars of `bar` slots. */
function unlikely(bar: number, hint?: number) {
  if (bar === hint) return 0;
  const odd = USUAL_BARS.has(bar) ? 0 : 1;
  if (hint) return bar % hint === 0 || hint % bar === 0 ? 0.5 : 1 + odd;
  // One or two slots a bar says nothing about how the bar is counted.
  return odd + (bar < 3 ? 0.05 : 0) + (bar > 16 ? 0.5 : 0);
}

/** No bar lines: time runs from the first note, in the widest slot every note start agrees on. */
function timeWithoutBars(onsets: readonly number[], extra: readonly number[], hint?: number): Timing {
  const first = onsets[0] ?? 0;
  const readings = [(c: number) => c, (c: number) => c - before(extra, c)].map((place) => ({ place, unit: onsets.map((c) => place(c) - place(first)).reduce(gcd, 0) || 2 }));
  const [typed, dropped] = readings;
  const { place, unit } = (typed && typed.unit > 1 ? typed : dropped) ?? { place: (c: number) => c, unit: 1 };
  // Tab typed a character a slot is cut in sixteenths.
  return { bar: hint ?? (unit === 1 ? 2 * DEFAULT_BAR : DEFAULT_BAR), at: (c) => Math.max(0, Math.round((place(c) - place(first)) / unit)) };
}
