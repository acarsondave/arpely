import type { Clip } from "../store/db";

/* Footage's shelves: kept clips grouped by month, then by the sitting (one technique check) that filmed them. */

type Sitting = { check: string; at: number; clips: Clip[] };
export type Month = {
  key: string;
  name: string;
  days: number;
  filmed: number;
  sittings: Sitting[];
};

const monthName = new Intl.DateTimeFormat(undefined, { month: "long" });
export { ANGLE, clipLength, sittingDate } from "../store/clipNames";

/**
 * Newest month first, newest sitting first, views in filming order. A month's `days` runs to today in the
 * current month (the bar shows how much of it so far was filmed) and to its last day before that.
 */
export function shelve(clips: readonly Clip[], now = new Date()): Month[] {
  const months = new Map<
    string,
    { at: Date; days: Set<number>; sittings: Map<string, Sitting> }
  >();
  for (const clip of [...clips].sort((a, b) => b.at - a.at)) {
    const d = new Date(clip.at);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const month = months.get(key) ?? {
      at: d,
      days: new Set(),
      sittings: new Map(),
    };
    months.set(key, month);
    month.days.add(d.getDate());
    const sitting = month.sittings.get(clip.check) ?? {
      check: clip.check,
      at: clip.at,
      clips: [],
    };
    month.sittings.set(clip.check, sitting);
    sitting.clips.push(clip);
  }
  return [...months].map(([key, m]) => {
    const current =
      m.at.getFullYear() === now.getFullYear() &&
      m.at.getMonth() === now.getMonth();
    const days = current
      ? now.getDate()
      : new Date(m.at.getFullYear(), m.at.getMonth() + 1, 0).getDate();
    const sittings = [...m.sittings.values()].map((s) => ({
      ...s,
      clips: s.clips.sort((a, b) => a.view - b.view || a.at - b.at),
    }));
    return {
      key,
      name: monthName.format(m.at),
      days,
      filmed: m.days.size,
      sittings,
    };
  });
}

/** Takes of the same view from earlier sittings, newest first: what a clip can be held against. */
export const earlierTakes = (clips: readonly Clip[], clip: Clip) =>
  clips
    .filter(
      (c) => c.view === clip.view && c.check !== clip.check && c.at < clip.at,
    )
    .sort((a, b) => b.at - a.at);

/** The clip a link to a check opens on: its fretting-hand view, the one you compare most, else its first. */
export function clipOfCheck(
  clips: readonly Clip[],
  check: string,
): Clip | undefined {
  const own = clips
    .filter((c) => c.check === check)
    .sort((a, b) => a.view - b.view);
  return own.find((c) => c.view === 1) ?? own[0];
}
