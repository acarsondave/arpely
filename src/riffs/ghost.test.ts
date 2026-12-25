import { expect, it } from 'vitest';
import { chipWidth, ghostAt, ghostsAt } from './ghost';
import type { Note } from './model';

const at = (s: number, t: number): Note => ({ s, t, f: 5 });
// A phone's staff: 22px chips on strings 24px apart, a 40 by 24 badge. Ten slots to the screen, or a whole loop squeezed in.
const phone = { slot: 31, gap: 24, chip: 22, y0: 30, slots: 16, pre: 0 };
const squeezed = { ...phone, slot: 17 };
const W = 40, H = 24;

function covers(n: Note, rest: Note[], staff: typeof phone) {
  const { left, top } = ghostAt([n, ...rest], n, W, H, staff);
  const x = (t: number) => (staff.pre + t + 0.5) * staff.slot;
  const l = x(n.t) - chipWidth(n.f, staff.chip) / 2 + left, mid = n.s * staff.gap - staff.chip / 2 + top + H / 2;
  const notes = rest.filter((o) => Math.abs(o.s * staff.gap - mid) < 21 && x(o.t) + 11 > l && x(o.t) - 11 < l + W);
  return { notes: notes.length, spills: l < -2 || l + W > (staff.pre + staff.slots) * staff.slot + 2 || mid < -2 || mid > 5 * staff.gap + 2, playhead: l < x(n.t + 1) && l + W > x(n.t + 1) };
}
const clear = { notes: 0, spills: false, playhead: false };

it.each([
  ['a note mid-riff', at(3, 5), [at(3, 4), at(3, 6)], phone],
  ['a note with one played on the string above', at(4, 5), [at(3, 4), at(3, 3)], phone],
  ['a high e, clear of the bar number', at(0, 5), [at(0, 4), at(0, 6)], phone],
  ['a low E, clear of the edge below', at(5, 5), [at(5, 4), at(5, 6)], phone],
  ['an A string with the next note above, on the low E line', at(4, 5), [at(3, 6), at(4, 4), at(3, 5)], phone],
  ['the last slot of a full chord', at(3, 15), [at(2, 15), at(4, 15)], phone],
  ['the second-last slot, with notes played behind it', at(3, 14), [at(2, 14), at(4, 14)], phone],
  ['the third slot of a squeezed loop, clear of the string names', at(3, 2), [at(2, 2), at(3, 5)], squeezed],
  ['a squeezed loop, clear of a note three slots back', at(3, 8), [at(2, 5), at(2, 6)], squeezed],
])('keeps the badge clear of everything for %s', (_, n, rest, staff) => {
  expect(covers(n, rest, staff)).toEqual(clear);
});

it('covers the playhead before it covers a note', () => {
  // A chord note with one played before it on its own string.
  expect(covers(at(4, 3), [at(3, 3), at(5, 3), at(4, 2)], phone)).toEqual({ ...clear, playhead: true });
});

it('goes past the outer string before it covers a note', () => {
  expect(covers(at(0, 0), [at(1, 0), at(0, 2)], phone)).toMatchObject({ notes: 0, spills: true });
});

it('goes to the corner behind a crowded chord before it hides a played note', () => {
  const n = at(3, 14);
  expect(covers(n, [at(2, 14), at(4, 14), at(3, 12)], { ...squeezed, slot: 15 })).toEqual(clear);
});

it('never hangs below the low E, where the scroll view cuts it off', () => {
  const chords = [2, 3, 4].flatMap((t) => [at(4, t), at(5, t)]).filter((o) => o.s !== 5 || o.t !== 3);
  const n = at(5, 3);
  expect(ghostAt([n, ...chords], n, W, H, phone).top).toBeLessThan(0);
});

it('hides a played note before it crosses the playhead onto the next one', () => {
  const n = at(3, 8);
  const rest = [at(2, 8), at(4, 8), at(2, 6), at(3, 6), at(4, 6), at(3, 11)];
  expect(ghostAt([n, ...rest], n, W, H, squeezed).left).toBeLessThanOrEqual(-W);
});

it('counts in the count-in slots and the width of a two-digit chip', () => {
  const n = { s: 3, t: 0, f: 12 };
  expect(ghostAt([n, at(3, 1)], n, W, H, { ...phone, pre: 2 }).left).toBe(-12);
});

it.each([
  ['a string', phone, [at(3, 4), at(3, 5)]],
  ['a string of a squeezed loop', squeezed, [at(3, 4), at(3, 5), at(3, 6)]],
  ['a high e', phone, [at(0, 4), at(0, 5)]],
  ['the low E', phone, [at(5, 4), at(5, 5), at(5, 6)]],
  ['the low E of a squeezed loop', squeezed, [at(5, 4), at(5, 5), at(5, 6)]],
  ['the low E at the end of a squeezed loop', squeezed, [at(5, 13), at(5, 14), at(5, 15)]],
  ['the low E at the end of a loop squeezed onto a small phone', { ...phone, slot: 15 }, [at(5, 13), at(5, 14), at(5, 15)]],
  ['the end of a loop squeezed onto a small phone', { ...phone, slot: 15 }, [at(3, 13), at(3, 14), at(3, 15)]],
  ['a chord', phone, [at(2, 5), at(3, 5)]],
])('keeps the badges of wrong notes in a row on %s apart, and never moves an earlier one', (_, staff, wrong) => {
  const place = (some: Note[]) => ghostsAt(wrong, some.map((n) => ({ n, w: W, h: H })), staff);
  const all = place(wrong);
  wrong.forEach((_, i) => expect(all.slice(0, i)).toEqual(place(wrong.slice(0, i))));
  const hits = all.flatMap((a, i) => all.slice(i + 1).filter((b) => Math.abs(a.left - b.left) < W && Math.abs(a.top - b.top) < H));
  expect(hits).toEqual([]);
  const mid = (n: Note) => ({ x: (staff.pre + n.t + 0.5) * staff.slot, y: staff.y0 + n.s * staff.gap });
  // A corner may touch, but the number inside every chip stays readable.
  const hidden = all.flatMap((b) => wrong.filter((n) => mid(n).x + 5 > b.left && mid(n).x - 5 < b.left + W && mid(n).y + 6 > b.top && mid(n).y - 6 < b.top + H));
  expect(hidden).toEqual([]);
});

it('stays inside the top and side of the staff with nowhere free by a high e', () => {
  const n = at(0, 0);
  const { left, top } = ghostAt([n, at(1, 0), at(0, 1)], n, W, H, phone);
  expect(top).toBe(11 - 30);
  expect(left).toBe(0);
});
