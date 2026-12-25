/* How filmed clips are named and grouped wherever they show: Footage's shelves and Progress's Recordings card. */

import type { Clip } from "./db";

export const ANGLE = ["Front", "Fretting hand", "Picking hand"] as const;

let dayMonth: Intl.DateTimeFormat | undefined;

/**
 * "7 Dec", the sitting's date as Footage prints it. The formatter is made on first use: the library imports this file
 * at launch, and a page's first Intl formatter takes about 65 ms on a slow phone.
 */
export const sittingDate = (at: number) => (dayMonth ??= new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" })).format(at);

/** "0:25". */
export const clipLength = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** A sitting is one check's takes, up to three angles filmed at once, dated by its newest take. */
export type Sitting = { check: string; at: number; clips: Clip[] };

/** Clips grouped by sitting, newest first: Recordings lists these, and the keep rule counts them. */
export function sittingsOf(clips: readonly Clip[]): Sitting[] {
  const by = new Map<string, Clip[]>();
  for (const c of clips) by.set(c.check, [...(by.get(c.check) ?? []), c]);
  return [...by].map(([check, cs]) => ({ check, at: Math.max(...cs.map((c) => c.at)), clips: cs })).sort((a, b) => b.at - a.at);
}

/** Settings' "Keep: last 10 sessions". Pinned clips stay whatever their age. */
export const KEEP_SITTINGS = 10;

/** Settings' "of 2 GB". It sits beside the 10 sessions: whichever is reached first lets older videos go. */
export const CAP_BYTES = 2e9;

/**
 * Ids of unpinned clips outside the newest KEEP_SITTINGS sittings, then, while the rest still weigh more than
 * CAP_BYTES, the oldest remaining sittings' unpinned clips. The sitting being filmed is never dropped. Pinned clips
 * don't count toward the cap: nothing can free them, so counting them would shrink the rule to the newest sitting.
 */
export function beyondKept(clips: readonly Clip[], filming: string): string[] {
  const sittings = sittingsOf(clips);
  const kept = new Set(sittings.slice(0, KEEP_SITTINGS).map((g) => g.check));
  const drop = new Set(clips.filter((c) => !c.kept && !kept.has(c.check)).map((c) => c.id));
  let bytes = clips.reduce((n, c) => (c.kept || drop.has(c.id) ? n : n + c.video.size), 0);
  for (const g of sittings.toReversed()) {
    if (bytes <= CAP_BYTES) break;
    if (g.check === filming) continue;
    for (const c of g.clips.filter((c) => !c.kept && !drop.has(c.id))) {
      drop.add(c.id);
      bytes -= c.video.size;
    }
  }
  return [...drop];
}

/** Settings warns "Near your 2 GB cap" from here, before the cap starts letting sessions go by itself. */
export const NEAR_BYTES = 0.9 * CAP_BYTES;

/** Settings' Free: the oldest sittings' unpinned clips until the rest weigh 60% of the cap; the newest sitting stays. */
export function freeable(clips: readonly Clip[]): Clip[] {
  let bytes = clips.reduce((n, c) => (c.kept ? n : n + c.video.size), 0);
  const out: Clip[] = [];
  for (const g of sittingsOf(clips.filter((c) => !c.kept)).slice(1).toReversed()) {
    if (bytes <= 0.6 * CAP_BYTES) break;
    for (const c of g.clips) {
      out.push(c);
      bytes -= c.video.size;
    }
  }
  return out;
}
