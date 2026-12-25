import { expect, test } from 'vitest';
import type { Hand } from './chordBar';
import type { Mark, Note } from './model';
import { perform } from './perform';

const play = (notes: Note[], marks: Mark[] = [], more: { strokes?: { t: number; shape: { s: number; f: number }[] }[]; hands?: Map<number, Hand> } = {}) =>
  perform({ notes, marks, slots: 16, bar: 8, ...more }).hits;
const E_MINOR = [0, 0, 0, 2, 2, 0].map((f, s) => ({ s, f }));

test('a fretted note is let go when the next one is played, an open one rings on', () => {
  const [low, open, high] = play([{ s: 4, f: 5, t: 0 }, { s: 5, f: 0, t: 2 }, { s: 4, f: 7, t: 3 }]);
  expect(low?.until).toBe(2);
  expect(open?.until).toBeUndefined();
  expect(high?.until).toBeUndefined();
});

test('notes picked across the strings of a held shape ring into each other until the hand moves', () => {
  const hits = play([{ s: 4, f: 3, t: 0 }, { s: 3, f: 2, t: 1 }, { s: 1, f: 1, t: 2 }, { s: 1, f: 3, t: 3 }]);
  expect(hits.map((h) => h.until)).toEqual([3, 3, 3, undefined]);
});

test('a chord rings through its own strums and stops at the next chord', () => {
  const hits = play([...E_MINOR.map((n) => ({ ...n, t: 0 })), { s: 5, f: 3, t: 8 }, { s: 4, f: 5, t: 8 }], [], { strokes: [{ t: 4, shape: E_MINOR }] });
  expect(hits.filter((h) => h.t === 0).map((h) => h.until)).toEqual([8, 8, 8, 8, 8, 8]);
});

test('a down stroke rolls from the low string, an up stroke brushes the top ones, softer', () => {
  const hits = play(E_MINOR.map((n) => ({ ...n, t: 0 })), [], { strokes: [{ t: 1, shape: E_MINOR }], hands: new Map([[0, 'D'], [1, 'U']]) });
  const down = hits.filter((h) => h.t === 0);
  const up = hits.filter((h) => h.t === 1);
  expect(down.map((h) => h.s)).toEqual([5, 4, 3, 2, 1, 0]);
  expect(up.map((h) => h.s)).toEqual([0, 1, 2, 3]);
  expect(down.every((h, i) => i === 0 || (h.lag ?? 0) > (down[i - 1]?.lag ?? 0))).toBe(true);
  expect(Math.max(...up.map((h) => h.gain))).toBeLessThan(Math.min(...down.map((h) => h.gain)) + 0.05);
});

test('a slide carries the sounding string to the next note, and a run of slides stays one note', () => {
  const hits = play([{ s: 2, f: 5, t: 0 }, { s: 2, f: 7, t: 2 }, { s: 2, f: 5, t: 4 }], [{ s: 2, t: 0, k: '/' }, { s: 2, t: 2, k: '\\' }]);
  expect(hits).toHaveLength(1);
  expect(hits[0]?.glides?.map(({ t, semis }) => [t, semis])).toEqual([[2, 2], [4, 0]]);
});

test('a hammered note is not picked, and is softer than one that is', () => {
  const [picked, hammered] = play([{ s: 2, f: 5, t: 1 }, { s: 2, f: 7, t: 3 }], [{ s: 2, t: 1, k: 'h' }]);
  expect(hammered).toMatchObject({ slurred: true, hard: false });
  expect(hammered?.gain).toBeLessThan(picked?.gain ?? 0);
});

test('a bend reaches the fret the tab gives, or a whole step when it gives none', () => {
  const bend = (to?: number) => play([{ s: 2, f: 7, t: 0 }], [{ s: 2, t: 0, k: 'b', to }])[0]?.glides?.[0]?.semis;
  expect(bend(8)).toBe(1);
  expect(bend()).toBe(2);
});

test('an x is a dead string: short, with no note joined to it', () => {
  const hits = play([{ s: 5, f: 3, t: 0 }, { s: 5, f: 5, t: 2 }], [{ s: 5, t: 0, k: '/' }, { s: 5, t: 1, k: 'x' }]);
  expect(hits.map((h) => !!h.dead)).toEqual([false, true, false]);
  expect(hits.every((h) => !h.glides)).toBe(true);
});

test('the first beat of the bar is played strongest', () => {
  const gains = play(Array.from({ length: 8 }, (_, t) => ({ s: 5, f: 1 + t, t }))).map((h) => h.gain);
  expect(Math.max(...gains)).toBe(gains[0]);
  expect(gains[1]).toBeLessThan(gains[2] ?? 0);
});

test('a slide off into nothing doesn’t swallow the next note on its string', () => {
  const again = (f: number, t: number) => play([{ s: 2, f: 7, t: 0 }, { s: 2, f, t }], [{ s: 2, t: 0, k: '/' }]);
  expect(again(7, 2)).toHaveLength(2);
  expect(again(9, 6)).toHaveLength(2);
  expect(again(0, 2)).toHaveLength(2);
  expect(again(9, 2)).toHaveLength(1);
});

test('a note slid to can still be bent', () => {
  const [hit] = play([{ s: 2, f: 5, t: 0 }, { s: 2, f: 7, t: 2 }], [{ s: 2, t: 0, k: '/' }, { s: 2, t: 2, k: 'b', to: 9 }]);
  expect(hit?.glides?.map((g) => g.semis)).toEqual([2, 4]);
});
