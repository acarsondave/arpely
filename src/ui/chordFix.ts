import { fretted } from '../store/chords';

/** Radius of a dot in a chord diagram. */
export const DOT = 8.4;
export type Point = readonly [x: number, y: number];
/** A chord as store/chords.ts writes it: frets, then fingers, strings 6 to 1. */
type Drawn = readonly [frets: string, fingers: string];

/**
 * How to turn a wrong chord into the asked one, by string (0 is the low E): `strays` are pressed and shouldn't be, `misses`
 * should be pressed and aren't. A move is one finger going to its own new place, each finger once, shortest first. That place
 * may already sound right under another finger (Am to D: 1 takes over from 3), so a string outside `moves` is simply let go.
 */
export function chordFix([shape, fing]: Drawn, [heard, heardFing]: Drawn) {
  const only = (a: string, b: string) => [...a].flatMap((c, s) => (fretted(c) && b[s] !== c ? [s] : []));
  const misses = only(shape, heard);
  const strays = only(heard, shape);
  const stays = (f: string) => [...fing].some((c, s) => c === f && heardFing[s] === f && heard[s] === shape[s]);
  const moves = strays
    .flatMap((from) => [...fing].flatMap((f, to) => (f !== '-' && f === heardFing[from] && !stays(f) ? [{ from, to }] : [])))
    .sort((a, b) => Math.abs(a.from - a.to) - Math.abs(b.from - b.to))
    .filter((m, i, all) => all.findIndex((n) => fing[n.to] === fing[m.to]) === i);
  return { misses, strays, moves };
}

/** How far an arrow's control point may sit off the straight line, tried in this order; a positive bow sags to the higher frets. */
const BOWS = [14, -14, 0, 18, -18, 22, -22, 26, -26, 30, -30, 34, -34, 38, -38, 42, -42, 46, -46, 50, -50, 54, -54, 58, -58];
/** An arrow's stroke, and its head's tip, two points along its middle and two back corners, from the end of the stroke: along it, then across. */
export const STROKE = 2.6;
const HEAD = [[2.8, 0], [-1, 0], [-4.7, 0], [-4.7, 3.75], [-4.7, -3.75]] as const;
/** Bare card wanted between an arrow's ink and a mark, and between the middles of two arrows. */
const GAP = 1;
const APART = 5;
/** An arrow that covers less ground than this is only a head. */
const SHORT = 9;

type Move = ReturnType<typeof chordFix>['moves'][number];
type Arrow = { move: Move; path: string; gap: number; on: Point[]; head: Point[]; score: number };
const near = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const closest = (ps: readonly Point[], qs: readonly Point[]) => Math.min(...ps.map((p) => Math.min(...qs.map((q) => near(p, q)))));
const orders = <T,>(all: readonly T[]): T[][] => (all.length < 2 ? [[...all]] : all.flatMap((x, i) => orders(all.filter((_, j) => j !== i)).map((rest) => [x, ...rest])));

/** Every way to draw one move, each scored on its own: clear marks count most, then a visible shaft, then keeping off the nut. */
function options(move: Move, from: Point, to: Point, others: readonly { p: Point; r: number }[], nut: number): Arrow[] {
  const clear = (ps: readonly Point[], ink: number) => Math.min(...ps.flatMap((p) => others.map((m) => near(p, m.p) - m.r - ink)));
  const d = near(from, to);
  const [ux, uy] = [(to[0] - from[0]) / d, (to[1] - from[1]) / d];
  const flip = ux < 0 ? -1 : 1;
  const next = move.from === move.to && d < 3 * DOT; // one fret along the string: no room to bow, so a short straight pointer from the dot to its ring
  return (next ? [0] : BOWS).map((bow) => {
    const mid: Point = next ? [from[0] + ux * 9, from[1] + uy * 9] : [(from[0] + to[0]) / 2 - uy * flip * bow, (from[1] + to[1]) / 2 + ux * flip * bow];
    const edge = (p: Point, r: number): Point => [p[0] + ((mid[0] - p[0]) / near(mid, p)) * r, p[1] + ((mid[1] - p[1]) / near(mid, p)) * r];
    const a = edge(from, next ? DOT - 0.4 : DOT + 1.5);
    const z = edge(to, DOT + (next ? 3.1 : 4.5));
    const on = Array.from({ length: 25 }, (_, i): Point => {
      const t = i / 24;
      const along = (k: 0 | 1) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * mid[k] + t * t * z[k];
      return [along(0), along(1)];
    });
    const [hx, hy] = [(to[0] - z[0]) / near(to, z), (to[1] - z[1]) / near(to, z)];
    const head = HEAD.map(([f, w]): Point => [z[0] + hx * f - hy * w, z[1] + hy * f + hx * w]);
    const gap = Math.min(clear(on, STROKE / 2), clear(head, 0));
    const ground = (z[0] - a[0]) * ux + (z[1] - a[1]) * uy;
    const score = 8 * Math.min(gap, GAP) + Math.min(ground, SHORT) / 2 - (on.some(([, y]) => Math.abs(y - nut) < 4) ? 4 : 0);
    return { move, path: `M${a.join(' ')} Q${mid.join(' ')} ${z.join(' ')}`, gap, on, head, score };
  });
}

/**
 * The arrows for the moves of a `chordFix`, on a diagram where `at` places a string's fret (or its open or muted mark). Each
 * bows just enough to pass round the marks it doesn't join, and never covers another arrow's head. An early arrow can box in
 * a later one, so every order is tried and the best set wins. `gap` is the card left bare between an arrow and the marks.
 */
export function arrows(shape: string, heard: string, { strays, moves }: ReturnType<typeof chordFix>, at: (s: number, fret: string) => Point) {
  const mark = (s: number, fret: string) => ({ p: at(s, fret), r: fretted(fret) ? DOT : 5 });
  const marks = [...strays.map((s) => mark(s, heard.charAt(s))), ...[...shape].map((c, s) => mark(s, c))];
  const nut = at(0, '1')[1] - 11; // half a fret over the first; an arrow along it is hard to see
  const ways = moves.map((move) => {
    const [from, to] = [at(move.from, heard.charAt(move.from)), at(move.to, shape.charAt(move.to))];
    return options(move, from, to, marks.filter(({ p }) => near(p, from) > 1 && near(p, to) > 1), nut);
  });
  const beside = new Map<Arrow, Map<Arrow, number>>();
  const cost = (a: Arrow, b: Arrow) => {
    const known = beside.get(a) ?? new Map<Arrow, number>();
    beside.set(a, known);
    const covers = () => Math.min(closest(a.on, b.head), closest(a.head, b.on), closest(a.head, b.head)) < 2.5;
    const value = known.get(b) ?? (APART - Math.min(APART, closest(a.on, b.on))) / 2 + (covers() ? 8 : 0);
    known.set(b, value);
    return value;
  };
  const sets = orders(ways).map((order) => {
    const set: Arrow[] = [];
    let total = 0;
    for (const way of order) {
      const worth = (a: Arrow) => a.score - Math.max(0, ...set.map((b) => cost(a, b)));
      const best = way.reduce((a, b) => (worth(b) > worth(a) + 0.01 ? b : a));
      total += worth(best);
      set.push(best);
    }
    return { set, total };
  });
  const { set } = sets.reduce((a, b) => (b.total > a.total + 0.01 ? b : a));
  return moves.flatMap((m) => set.filter((a) => a.move === m));
}
