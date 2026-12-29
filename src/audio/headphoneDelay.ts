/*
 * The delay of headphones, from the strums themselves: the stand-in for headphones whose delay was never measured
 * (HeadphoneCheck). The mic can't hear a click that plays in someone's ears, and a browser can leave out a wireless link's
 * fifth of a second. Then every right strum looks late by the same amount. Hardly anybody plays an eighth of a second
 * behind the click all the time, so strums that gather there are telling the delay, however unevenly they gather.
 */

/** The longest delay looked for, as ClickEar's. */
const LONGEST_SEC = 0.4;
/** Less than this past the figure known already may be the player, and is scored as such. */
const PLAYER_SEC = 0.12;
/** The furthest ahead of the click a player is taken to be, steadily. */
const AHEAD_SEC = 0.1;
/** How far a learner's strums spread around the beat: each counts for a delay by how near it lands, not by a yes or no. */
const SPREAD_SEC = 0.045;
/** What a strum in a rest takes off, against one on a stroke. */
const IN_REST = 0.5;
/** The first delay that fits this nearly as well as the best is taken: where every slot is played, a slot later fits too. */
const AS_GOOD = 0.85;
/** A shift this close to whole slots may be the right strums on the wrong counts. */
const SLOT_SEC = 0.03;
/** What a delay is taken to be, for that question only, when the browser gives none. */
const USUAL_SEC = 0.03;
/** Strums it takes, how well they must fit the delay (1 is dead on), and by how much better than the figure known already. */
export const LEAST = 12;
const FITS = 0.3;
const BETTER = 0.2;
/** Only the latest strums are asked, so a rough start ages out. */
const LATEST = 48;
const TRY_SEC = 0.01;

/** Whether the pattern plays a slot, counted from the take's first click. */
export type Plays = (slot: number) => boolean;

/**
 * Seconds from a click being booked to a strum on it reaching the mic, or null when the strums don't say. `strums` count
 * from the take's first click as the mic heard them, `step` is a slot in seconds and `said` the figure known already.
 */
export function delayFrom(strums: readonly number[], step: number, plays: Plays, said: number | null): number | null {
  const asked = strums.slice(-LATEST);
  if (asked.length < LEAST) return null;
  const near = (t: number, delay: number) => {
    const slot = Math.round((t - delay) / step);
    const off = t - delay - slot * step;
    return { off, played: plays(slot), weight: Math.exp(-0.5 * (off / SPREAD_SEC) ** 2) };
  };
  const fit = (delay: number) => asked.reduce((sum, t) => {
    const { played, weight } = near(t, delay);
    return sum + (played ? weight : -IN_REST * weight);
  }, 0) / asked.length;
  const usual = said ?? USUAL_SEC;
  const tried: { delay: number; fits: number }[] = [];
  for (let delay = usual - AHEAD_SEC; delay <= LONGEST_SEC; delay += TRY_SEC) tried.push({ delay, fits: fit(delay) });
  const best = Math.max(...tried.map((x) => x.fits));
  // The ends of the range are no peaks: what they lean towards lies outside it.
  const peak = tried.find((x, i) => x.fits >= best * AS_GOOD && x.fits >= (tried[i - 1]?.fits ?? Infinity) && x.fits >= (tried[i + 1]?.fits ?? Infinity));
  if (!peak || peak.fits < FITS) return null;
  const past = peak.delay - usual;
  if (said !== null && (past < PLAYER_SEC || peak.fits - fit(usual) < BETTER)) return null;
  const slots = Math.round(past / step);
  if (slots !== 0 && Math.abs(past - slots * step) < SLOT_SEC) return null;
  // Tried in steps of 10 ms; where the strums on strokes gather round it is the delay itself.
  let off = 0;
  let weight = 0;
  for (const n of asked.map((t) => near(t, peak.delay))) {
    if (!n.played) continue;
    off += n.off * n.weight;
    weight += n.weight;
  }
  return peak.delay + off / weight;
}

/**
 * Seconds from a click being booked to the player hearing it, for the lights to keep to. `latency` runs on to the mic. A
 * wired or built-in mic adds next to nothing; a wireless one (`wireless`) takes about as long again as the way out, whatever less the browser says.
 */
export const toTheEar = (latency: number, said: number | null, wireless: boolean) => (wireless ? Math.min(latency, Math.max(said ?? 0, latency / 2)) : latency);
