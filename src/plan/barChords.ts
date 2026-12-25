import { isChord, type ChordName } from '../store/chords';

/*
 * The chords inside one bar. A bar holds its first chord and, when it changes partway, `then`: each later chord and
 * the beat it comes in on. A bar of one chord has no `then`, so songs saved before bars could be split read as they are.
 */

/** `N` is `ChordName` where every chord must have a shape, as in the editor; a chart from a lesson may hold any name. */
export type BarChord<N extends string = string> = { chord: N; /** 0-based beat it starts on; a lesson's chord may come in between beats. */ at: number };
export type Chorded<N extends string = string> = { chord: N; then?: readonly BarChord<N>[]; /** In a draft whose time signature was changed: the bar's chords as last picked, and the beats they were picked in. */ was?: { beats: number; chords: readonly BarChord<N>[] } };

/** The bar's chords in order. One that repeats the chord before it is no change, so it isn't listed. */
export const chordsOf = <N extends string>(bar: Chorded<N>): BarChord<N>[] =>
  [{ chord: bar.chord, at: 0 }, ...(bar.then ?? [])].filter((c, i, all) => c.chord !== all[i - 1]?.chord);

/** "G then D", as a screen reader says a bar. */
export const sayBar = (bar: Chorded) => chordsOf(bar).map((c) => c.chord).join(' then ');

/** Which of the bar's chords sounds on a beat, by its place in `chordsOf`. */
export const partAt = (bar: Chorded, beat: number) => chordsOf(bar).findLastIndex((c) => c.at <= beat);

/** The bar with these chords in it; one chord leaves no `then`. */
function holding<B extends Chorded>(bar: B, [first, ...later]: readonly BarChord[]): B {
  const next = { ...bar, chord: first?.chord ?? bar.chord };
  if (later.length) next.then = later;
  else delete next.then;
  delete next.was;
  return next;
}

/** Puts a chord on a beat, where it lasts until the bar's next change. Repeats stay for now: tapping through chords may pass one. */
export function withChord<B extends Chorded>(bar: B, beat: number, chord: ChordName): B {
  const all = [{ chord: bar.chord, at: 0 }, ...(bar.then ?? [])].filter((c) => c.at !== beat);
  return holding(bar, [...all, { chord, at: beat }].sort((a, b) => a.at - b.at));
}

/** Whether a chord repeats the one before it, so the bar doesn't show it. */
export const hasRepeat = (bar: Chorded) => chordsOf(bar).length <= (bar.then?.length ?? 0);

/** The bar as it is saved: repeats folded away. */
export const settled = <B extends Chorded>(bar: B): B => holding(bar, chordsOf(bar));

/**
 * The bar recounted from `beats` to `now`: a change halfway through stays halfway. Two that land together leave the later.
 * It counts from the chords as they were picked, so trying one time signature after another loses nothing.
 */
export function recounted<B extends Chorded>(bar: B, beats: number, now: number): B {
  const was = bar.was ?? { beats, chords: chordsOf(bar) };
  if (was.beats === now) return holding(bar, was.chords);
  const at = new Map(was.chords.map((c) => [c.at && Math.min(now - 1, Math.max(1, Math.round((c.at * now) / was.beats))), c.chord]));
  // Folded here, so nothing later takes this for a chord the user set back, and drops `was` with it.
  const next = settled(holding(bar, [...at].map(([beat, chord]) => ({ chord, at: beat }))));
  return was.chords.length > 1 ? { ...next, was } : next;
}

/** Whether a stored bar's chords can all be drawn and sit in order inside its beats. */
export function readableBar(bar: { chord?: unknown; then?: unknown } | null, beats: number) {
  if (!bar || !isChord(bar.chord)) return false;
  if (bar.then === undefined) return true;
  let last = 0;
  return Array.isArray(bar.then) && bar.then.every((c: Partial<BarChord> | null) => {
    const ok = !!c && isChord(c.chord) && Number.isInteger(c.at) && Number(c.at) > last && Number(c.at) < beats;
    last = Number(c?.at);
    return ok;
  });
}

/** The next chord that isn't the one sounding: the next change of shape, not just the next bar. */
export function nextChord(bars: readonly Chorded[], bar: number, part: number): string {
  const here = bars[bar];
  if (!here) return '';
  const chords = chordsOf(here);
  const now = chords[part]?.chord ?? here.chord;
  if (chords[part + 1]) return chords[part + 1]?.chord ?? now;
  for (let i = bar + 1; i < bars.length; i++) {
    const c = chordsOf(bars[i] ?? here).find((x) => x.chord !== now);
    if (c) return c.chord;
  }
  return now;
}
