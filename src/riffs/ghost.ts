import type { Note } from './model';

/** The staff as drawn, in px: `slot` and `gap` are one column and one string space, `y0` is the room above the high e. */
export type StaffBox = { slot: number; gap: number; chip: number; y0: number; slots: number; pre: number };

/** A chip's width: two digits need more room than the circle has. */
export const chipWidth = (f: number, chip: number) => chip + (f > 9 ? 6 : 0);

/** Clear air kept between a badge and another note. Also how far a badge may pass the staff's edge and still look on it. */
const AIR = 2;

/** A placed badge, in px from the track's left and the high e. */
type Box = { left: number; right: number; mid: number; h: number };

/**
 * Every wrong note's badge, as px from the track's top left. They're placed in the order given, so an earlier badge
 * doesn't move when a later one appears; the later one keeps clear of it.
 */
export function ghostsAt(notes: readonly Note[], badges: readonly { n: Note; w: number; h: number }[], staff: StaffBox) {
  const { slot, gap, chip, y0, pre } = staff;
  const placed: Box[] = [];
  return badges.map(({ n, w, h }) => {
    const at = ghostAt(notes, n, w, h, staff, placed);
    const left = (pre + n.t + 0.5) * slot - chipWidth(n.f, chip) / 2 + at.left;
    const top = n.s * gap - chip / 2 + at.top;
    placed.push({ left, right: left + w, mid: top + h / 2, h });
    return { left, top: y0 + top };
  });
}

/**
 * Where a wrong note's badge (`w` by `h`) goes, as px from its chip's top left. The places around the chip are tried in
 * order and the one that costs least wins. Off the staff's side (cut off, or over the string names) is worst, then
 * another note or placed badge, then past the outer strings, then the playhead, which has moved on to the next slot.
 */
export function ghostAt(notes: readonly Note[], n: Note, w: number, h: number, { slot, gap, chip, y0, slots, pre }: StaffBox, placed: readonly Box[] = []) {
  const cw = chipWidth(n.f, chip);
  const x = (t: number) => (pre + t + 0.5) * slot;
  const chipLeft = x(n.t) - cw / 2;
  // On the high e there is no string above, so the badge is held inside the staff's top, where it may cover the bar number.
  const over = Math.max(-chip * 0.05 - h, chip / 2 - y0 - n.s * gap);
  const under = chip * 1.05;
  const beside = (chip - h) / 2;
  const back = cw - w;
  const middle = back / 2;
  // Beside the chip, the badge gives up its own gap before it runs off the staff.
  const end = (pre + slots) * slot;
  const before = Math.min(-w, Math.max(-w - 4, -chipLeft));
  const after = Math.max(cw, Math.min(cw + 4, end - chipLeft - w));
  // The last figure is a place's own cost: off the chip's corner reads as further from its note, so only when crowded.
  const all = [
    [back, over, 0], [back, under, 0], [before, beside, 0],
    [middle, over, 0], [middle, under, 0],
    [0, over, 0], [0, under, 0], [after, beside, 0],
    [before, over, 1.5], [before, under, 1.5],
    // A row further out, past a badge already there: the low E only has room on one side.
    ...(placed.length ? [[middle, 2.5], [back, 2.5], [0, 2.5], [before, 4]].flatMap(([dx = 0, own = 0]) => [[dx, over - h - AIR, own], [dx, under + h + AIR, own]] as const) : []),
  ] as const;
  // Under the low E there is no string, and the scroll view cuts off what hangs there. A second row up makes up for it,
  // held inside the staff's end, which the last chip of a squeezed loop passes.
  const places = n.s === 5
    ? [...all.filter(([, dy]) => dy < under), ...(placed.length > 1 ? [middle, back, 0].map((dx) => [Math.min(dx, end - chipLeft - w), over - 2 * (h + AIR), 3] as const) : [])]
    : all;
  const cost = ([dx, dy, own]: readonly [number, number, number]) => {
    const left = chipLeft + dx, right = left + w;
    const mid = n.s * gap - chip / 2 + dy + h / 2;
    // A corner touched costs less than a number hidden, and a note already played less than one still to read.
    const covered = notes.reduce((sum, o) => {
      if (o === n) return sum;
      const half = chipWidth(o.f, chip) / 2;
      const wide = Math.min(right, x(o.t) + half + AIR) - Math.max(left, x(o.t) - half - AIR);
      const tall = (chip + h) / 2 - AIR - Math.abs(o.s * gap - mid);
      return wide > 0 && tall > 0 ? sum + (o.t < n.t ? 2.5 : 3) + 3 * Math.min(1, (wide * tall) / (chip * chip)) : sum;
    }, 0);
    const stacked = placed.reduce((sum, b) => {
      const wide = Math.min(right, b.right + AIR) - Math.max(left, b.left - AIR);
      const tall = (b.h + h) / 2 + AIR - Math.abs(b.mid - mid);
      return wide > 0 && tall > 0 ? sum + 3 + 3 * Math.min(1, (wide * tall) / (chip * chip)) : sum;
    }, 0);
    const offSide = left < -AIR || right > end + AIR;
    const offEdge = mid < -AIR || mid > 5 * gap + AIR;
    const head = x(n.t + 1);
    return own + (offSide ? 7 : 0) + covered + stacked + (offEdge ? 2 : 0) + (left < head && right > head ? 1 : 0);
  };
  const best = places.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  return { left: best[0], top: best[1] };
}
