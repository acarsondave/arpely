import type { Hit, Score } from '../audio/player';
import type { Hand, Stroke } from './chordBar';
import { beatIn } from './count';
import { midi, type Mark, type Note } from './model';

/*
 * How a hand plays what a tab writes: what rings and what is let go, which way a chord is strummed, where the weight
 * falls, and how slides, bends and hammer-ons join notes. Times are the tab's slots.
 */

type Tab = {
  notes: readonly Note[];
  marks?: readonly Mark[];
  /** Repeats of a shape already written, and the strumming hand by slot (chartTab.ts). */
  strokes?: readonly Stroke[];
  hands?: ReadonlyMap<number, Hand>;
  /** Slots where whatever is ringing is stopped, in order. */
  stops?: readonly number[];
  slots: number;
  bar: number;
  beat?: number;
};

/** Between neighbouring strings of a strum, in seconds; an up stroke is the quicker flick. */
const ROLL_SEC = { D: 0.013, U: 0.009, X: 0.006 };
/** An up stroke brushes this many of the top strings. */
const UP_STRINGS = 4;
const UP_GAIN = 0.7;
const SLUR_GAIN = 0.8;
const DEAD_GAIN = 0.7;
/** Weight on the bar's first slot, its other beats, and between beats. */
const ACCENT = { bar: 1, beat: 0.9, off: 0.78 };
/** A bend with no fret written goes up a whole step, the usual reading of a bare `b`. */
const BEND_SEMIS = 2;
/** The widest slide one string can carry before it is picked again. An open string has no fret to slide to. */
const SLIDE_SEMIS = 12;

type Moment = { t: number; picked: Note[]; hand?: Hand; dead: number[] };

/** Everything struck at the same time, in order. */
function moments({ notes, marks = [], strokes = [], hands }: Tab): Moment[] {
  const by = new Map<number, Moment>();
  const at = (t: number) => {
    const m = by.get(t) ?? { t, picked: [], hand: hands?.get(t), dead: [] };
    by.set(t, m);
    return m;
  };
  for (const n of notes) at(n.t).picked.push(n);
  for (const { t, shape } of strokes) at(t).picked.push(...shape.map((n) => ({ ...n, t })));
  for (const m of marks) if (m.k === 'x') at(m.t).dead.push(m.s);
  return [...by.values()].sort((a, b) => a.t - b.t);
}

const isOne = (m?: Moment) => m?.picked.length === 1 && !m.dead.length;
const stringOf = (m?: Moment) => m?.picked[0]?.s;

/** Whether what was sounding at `i` is still held when `i + 1` is struck: the same chord, or notes picked across strings. */
function holds(all: readonly Moment[], i: number, shape: readonly Note[]): boolean {
  const next = all[i + 1];
  if (!next || next.dead.length) return false;
  if (shape.length > 1) return next.picked.every((n) => (n.f === 0 && next.picked.length === 1) || shape.some((h) => h.s === n.s && h.f === n.f));
  const across = (k: number) => {
    const three = [all[k], all[k + 1], all[k + 2]];
    return three.every(isOne) && new Set(three.map(stringOf)).size === 3;
  };
  return across(i - 1) || across(i);
}

export function perform(tab: Tab): Score {
  const all = moments(tab);
  const perBeat = beatIn(tab);
  const weight = (t: number) => (t % tab.bar === 0 ? ACCENT.bar : t % perBeat === 0 ? ACCENT.beat : ACCENT.off);
  const joins = new Map((tab.marks ?? []).filter((m) => m.k !== 'x').map((m) => [`${m.s},${m.t}`, m]));
  /** The last note on each string and its hit, for a mark that joins it to the next. */
  const last: ({ n: Note; hit: Hit; plucked: number } | undefined)[] = [];
  const hits: Hit[] = [];
  let shape: readonly Note[] = [];

  all.forEach((m, i) => {
    if (i === 0 || !holds(all, i - 1, shape)) shape = m.picked;
    // Held notes stop where the hand next moves; an open string needs no finger, so only a new chord stops it.
    let j = i;
    while (j < all.length - 1 && holds(all, j, shape.length > 1 ? shape : (all[j]?.picked ?? []))) j++;
    const moved = all[j + 1];
    const chord = all.slice(i + 1).find((x) => x.dead.length || (x.picked.length > 1 && x.picked.some((n) => !m.picked.some((h) => h.s === n.s && h.f === n.f))));

    const dir = m.hand ?? 'D';
    const brushed = dir === 'U' && m.picked.length > UP_STRINGS ? m.picked.filter((n) => n.s < UP_STRINGS) : m.picked;
    const struck = [...brushed].sort((a, b) => (dir === 'U' ? a.s - b.s : b.s - a.s));
    const roll = ROLL_SEC[dir];
    // Each string of a chord is softer than a note alone, so a strum is fuller but not many times louder.
    const share = 1 / Math.sqrt(Math.max(1, struck.length)) ** 1.1;
    const gain = weight(m.t) * share * (dir === 'U' ? UP_GAIN : 1);

    let k = 0;
    for (const n of struck) {
      const before = last[n.s];
      // A mark joins two frets within a beat. Past that it was a slide off into nothing, and the next note is picked.
      const join = before && n.f !== before.n.f && n.t - before.n.t <= perBeat ? joins.get(`${n.s},${before.n.t}`) : undefined;
      const own = joins.get(`${n.s},${n.t}`);
      const over = Math.min(perBeat, ((moved?.t ?? n.t + perBeat) - n.t) / 2);
      const bend = own?.k === 'b' ? { t: n.t + over, semis: own.to === undefined ? BEND_SEMIS : own.to - n.f, over } : undefined;
      const semis = before ? n.f - before.plucked : 0;
      if (before && join && n.f && (join.k === '/' || join.k === '\\') && Math.abs(semis) <= SLIDE_SEMIS) {
        // The slid note is never picked: the string already sounding carries on to it.
        (before.hit.glides ??= []).push({ t: n.t, semis, over: n.t - before.n.t });
        before.hit.until = n.f ? moved?.t : chord?.t;
        if (bend) before.hit.glides.push({ ...bend, semis: semis + bend.semis });
        if (own?.k === '~') before.hit.waver = n.t;
        last[n.s] = { ...before, n };
        continue;
      }
      const slurred = join?.k === 'h' || join?.k === 'p';
      const hit: Hit = { t: n.t, lag: k++ * roll, s: n.s, midi: midi(n), gain: gain * (slurred ? SLUR_GAIN : 1), hard: !slurred && dir === 'D' && weight(n.t) === ACCENT.bar, slurred, until: n.f ? moved?.t : chord?.t };
      if (bend) hit.glides = [bend];
      if (own?.k === '~') hit.waver = n.t;
      hits.push(hit);
      last[n.s] = { n, hit, plucked: n.f };
    }
    m.dead.sort((a, b) => b - a).forEach((s, d) => {
      hits.push({ t: m.t, lag: d * ROLL_SEC.X, s, midi: midi({ s, f: 0 }), gain: (weight(m.t) * DEAD_GAIN) / Math.sqrt(m.dead.length), dead: true });
      last[s] = undefined;
    });
  });
  for (const h of hits) {
    const stop = tab.stops?.find((t) => t > h.t);
    if (!h.dead && stop !== undefined) h.until = Math.min(stop, h.until ?? stop);
  }
  return { hits, length: tab.slots };
}
