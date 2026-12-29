/*
 * The delay of headphones, from the strums themselves. The mic can't hear a click that plays in someone's ears, and a
 * browser can leave out a wireless link's fifth of a second. Then every right strum looks late by the same amount. Hardly anybody
 * plays an eighth of a second behind the click and stays that steady, so strums that do are telling the delay.
 */
import { IN_TIME_MS } from './groove';

/** The longest delay looked for, as ClickEar's. */
const LONGEST_SEC = 0.4;
/** Less than this past the browser's own figure may be the player, and is scored as such. */
const PLAYER_SEC = 0.12;
/** The furthest ahead of the click a player is taken to be, steadily. */
const AHEAD_SEC = 0.1;
/**
 * Another reading of the strums is as good when it puts this share as many in time. The question is put again with every
 * strum, so one lucky run is enough to get past a higher one; old faithful read a slot out has two thirds in time.
 */
const AS_GOOD = 0.7;
/** A shift this close to whole slots may be the right strums on the wrong counts. */
const SLOT_SEC = 0.03;
/** What a delay is taken to be, for that question only, when the browser gives none. */
const USUAL_SEC = 0.03;
/** Strums it takes, and how many of them must land in time at one delay. */
export const LEAST = 12;
const STEADY = 0.7;
/** Only the latest strums are asked, so a rough start ages out. */
const LATEST = 32;
const TRY_SEC = 0.005;

/** Whether the pattern plays a slot, counted from the take's first click. */
export type Plays = (slot: number) => boolean;

/**
 * Seconds from a click being booked to a strum on it reaching the mic, or null when the strums don't say. `strums` count
 * from the take's first click as the mic heard them, `step` is a slot in seconds and `said` the browser's own figure.
 */
export function delayFrom(strums: readonly number[], step: number, plays: Plays, said: number | null): number | null {
  const asked = strums.slice(-LATEST);
  if (asked.length < LEAST) return null;
  const off = (t: number, delay: number) => {
    const slot = Math.round((t - delay) / step);
    return plays(slot) ? t - delay - slot * step : Infinity;
  };
  const inTime = (delay: number) => asked.filter((t) => Math.abs(off(t, delay)) <= IN_TIME_MS / 1000);
  let best = { delay: 0, n: 0 };
  for (let delay = 0; delay <= LONGEST_SEC; delay += TRY_SEC) {
    const n = inTime(delay).length;
    if (n > best.n) best = { delay, n };
  }
  if (best.n < asked.length * STEADY) return null;
  // The first delay that fits is the edge of those that do; the middle strum is the delay itself.
  const offs = asked.map((t) => off(t, best.delay)).filter((o) => Math.abs(o) < 2 * (IN_TIME_MS / 1000)).sort((a, b) => a - b);
  const delay = best.delay + (offs[offs.length >> 1] ?? 0);
  const usual = said ?? USUAL_SEC;
  const past = delay - usual;
  if (said !== null && past < PLAYER_SEC) return null;
  const slots = Math.round(past / step);
  if (slots !== 0 && Math.abs(past - slots * step) < SLOT_SEC) return null;
  // Where every slot is played, a little early looks the same as a slot late. The player's own reading comes first.
  for (let own = delay - step; own > usual - AHEAD_SEC; own -= step) {
    if (own < usual + PLAYER_SEC && inTime(own).length >= best.n * AS_GOOD) return null;
  }
  return delay;
}

/**
 * Seconds from a click being booked to the player hearing it, for the lights to keep to. `latency` runs on to the mic. A
 * wired or built-in mic adds next to nothing; a wireless one (`wireless`) takes about as long again as the way out, whatever less the browser says.
 */
export const toTheEar = (latency: number, said: number | null, wireless: boolean) => (wireless ? Math.min(latency, Math.max(said ?? 0, latency / 2)) : latency);
