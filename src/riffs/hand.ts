import type { Note } from './model';

/** The fret the first finger sits at for each note: the hand stays put while the notes fit its four frets, and moves when one doesn't. */
export function handAt(notes: readonly Note[]): number[] {
  const at = notes.map(() => 1);
  let group: number[] = [];
  let [lo, hi] = [Infinity, 0];
  const settle = () => group.forEach((i) => { at[i] = lo === Infinity ? 1 : lo; });
  for (const i of notes.map((_, k) => k).sort((x, y) => (notes[x]?.t ?? 0) - (notes[y]?.t ?? 0))) {
    const f = notes[i]?.f ?? 0;
    if (f > 0 && Math.max(hi, f) - Math.min(lo, f) > 3) {
      settle();
      [group, lo, hi] = [[], f, f];
    } else if (f > 0) [lo, hi] = [Math.min(lo, f), Math.max(hi, f)];
    group.push(i);
  }
  settle();
  return at;
}
