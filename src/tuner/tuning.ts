import { centsFrom, median, midiOf, type Tuning } from '../audio/tunings';
import { euro, type Euro } from './euro';

export { REF_DEFAULT, REF_MAX, REF_MIN, refCentsOf } from '../audio/tunings';

/** The six letters as the page subtitle shows them ("EADGBE"). */
export const tuningLetters = (t: Tuning) => t.strings.map((s) => s.slice(0, -1)).join('');

/** In tune: the ±5¢ band the gauge draws in green. */
export const IN_TUNE = 5;
/** How long a string must sit in the band before its chip ticks, so a needle swinging through 0 doesn't count. */
const SETTLE_SEC = 0.5;
/** Readings smoothed per string: a median of the last few frames, so one wobbly frame never moves the needle. */
const SMOOTH = 5;

/* The calm readout (docs/DECISIONS.md "The tuner settles before it speaks"). Times are reading
   times, so the fixtures and the mic behave the same. */
/** A first note shows once two frames agree. ear-engine has already waited out the attack before it names a string. */
const ENTER_SEC = 0.01;
/** Another string takes over once two frames agree on it too: ear-engine renames only at a pluck, or when it is sure. */
const SWITCH_SEC = 0.01;
/** And only when the pitch is this much nearer it, semitones: halfway between two strings the name must not flip. */
const NEARER = 0.2;
/** Green is what the tuner hears, not what it remembers: this long after the last reading "In tune" fades to "nearly". */
const TRUST_SEC = 1.5;
/** After this much silence the next pluck counts as a fresh note, and a "several strings" screen clears. */
const HOLD_SEC = 0.6;
/** Several strings must ring this long before the screen asks for one at a time; a pick's attack is shorter. */
const CROWD_SEC = 0.25;
/** "In tune" shows once the reading holds in the band this long, and lets go only past IN_TUNE + LET_GO. */
const STEADY_SEC = 0.2;
const LET_GO = 2;

/** Ticked for good once in tune, until the tuner starts again. A string left out of tune keeps nothing. */
type Mark = { s: 'ok' } | { s: 'none' };

export type TunerState = {
  marks: Mark[];
  /** The string being tuned right now; null in silence or when several ring. */
  now: number | null;
  cents: number | null;
  /** Held in the band long enough to say "In tune". */
  steady: boolean;
  /** Several strings at once: no single pitch to show. */
  crowded: boolean;
  /** Per string mode: the string every reading is measured against. */
  pinned: number | null;
  recent: number[];
  inBandSince: number | null;
  /** The last frame that heard the shown string (or the crowd); the hold counts from here. */
  heardAt: number | null;
  /** The nearest string while it hasn't yet held long enough to take over. */
  cand: { string: number; since: number; raws: number[] } | null;
  crowdSince: number | null;
  euro: Euro | null;
};

export const startTuner = (pinned: number | null = null): TunerState => ({
  marks: Array.from({ length: 6 }, () => ({ s: 'none' })),
  now: null,
  cents: null,
  steady: false,
  crowded: false,
  pinned,
  recent: [],
  inBandSince: null,
  heardAt: null,
  cand: null,
  crowdSince: null,
  euro: null,
});

/** One reading: a pitch (fractional MIDI), silence (null), or several strings at once. */
export type Reading = { midiFloat: number | null; crowded: boolean; t: number };

/** Frames a first note needs as well as ENTER_SEC: one stray attack frame and its neighbour can't name a string. */
const ENTER_FRAMES = 2;

/** Nothing measured: the next string starts its smoothing afresh. */
const blank = (state: TunerState): TunerState => ({ ...state, now: null, cents: null, steady: false, crowded: false, recent: [], inBandSince: null, cand: null, euro: null });

/**
 * Folds one reading into the tuner. Auto measures against the nearest string; Per string against the
 * pinned one. `refCents` shifts every target when the reference isn't A4 = 440.
 */
export function step(state: TunerState, r: Reading, tuning: Tuning, refCents: number): TunerState {
  const lapsed = state.heardAt === null || r.t - state.heardAt >= HOLD_SEC;
  if (r.crowded) {
    if (state.crowded) return { ...state, heardAt: r.t };
    const since = state.crowdSince ?? r.t;
    if (r.t - since < CROWD_SEC) return state.crowdSince === since ? state : { ...state, crowdSince: since };
    return { ...blank(state), crowded: true, crowdSince: since, heardAt: r.t };
  }
  if (r.midiFloat === null) {
    const steady = state.steady && state.heardAt !== null && r.t - state.heardAt < TRUST_SEC;
    const calm = state.crowdSince === null && state.cand === null && state.steady === steady ? state : { ...state, crowdSince: null, cand: null, steady };
    // The last note stays up through the ring's decay and the pause before the next pluck (GuitarTuna does the
    // same); it clears only once every string is ticked, so the finished screen can show.
    if ((state.now === null && !state.crowded) || !lapsed || (state.now !== null && !allTuned(state))) return calm;
    return { ...blank(calm), heardAt: null };
  }
  const targets = tuning.strings.map(midiOf);
  const pitch = r.midiFloat;
  const gap = (i: number) => Math.abs(pitch - (targets[i] ?? Infinity));
  const shown = lapsed || state.crowded ? null : state.now;
  const nearest = targets.reduce((best, _, i) => (gap(i) < gap(best) ? i : best), 0);
  const string = state.pinned ?? (shown !== null && gap(shown) - gap(nearest) < NEARER ? shown : nearest);
  let base: TunerState = state.crowdSince === null ? state : { ...state, crowdSince: null };
  const off = centsFrom(pitch, targets[string] ?? pitch, refCents);
  // An attack often reads an octave out (E5 for E4). Folding octaves keeps the needle from slamming to the stop.
  // One octave only: a pinned E2 must not read an E4 as in tune.
  const raw = off - 1200 * Math.max(-1, Math.min(1, Math.round(off / 1200)));
  let prior = base.recent;
  if (string !== shown) {
    // Until the new string has held, the screen keeps what it showed: no flicker through a pluck's attack.
    // Its frames are kept, so the median is full the moment it takes over.
    const held = state.cand?.string === string ? state.cand : { string, since: r.t, raws: [] };
    const cand = { ...held, raws: [...held.raws, raw].slice(-SMOOTH) };
    const waiting = shown === null ? r.t - cand.since < ENTER_SEC || cand.raws.length < ENTER_FRAMES : r.t - cand.since < SWITCH_SEC;
    if (waiting) return { ...base, cand };
    base = blank(base);
    prior = held.raws;
  }
  const recent = [...prior, raw].slice(-SMOOTH);
  const smooth = euro(base.euro, median(recent), r.t);
  const cents = Math.round(smooth.x);
  // In the band at ±5, out only past ±7, on the unrounded reading: no blinking at the edge, steady or not.
  const near = Math.abs(smooth.x);
  const inBandSince = base.inBandSince !== null && near <= IN_TUNE + LET_GO ? base.inBandSince : near <= IN_TUNE ? r.t : null;
  const steady = inBandSince !== null && r.t - inBandSince >= STEADY_SEC;
  const settled = inBandSince !== null && r.t - inBandSince >= SETTLE_SEC;
  const { marks } = base;
  return {
    ...base,
    marks: settled && marks[string]?.s !== 'ok' ? marks.map((m, i) => (i === string ? { s: 'ok' } : m)) : marks,
    now: string,
    cents,
    steady,
    crowded: false,
    recent,
    inBandSince,
    heardAt: r.t,
    cand: null,
    euro: smooth,
  };
}

export const allTuned = (state: TunerState) => state.marks.every((m) => m.s === 'ok');

/** Pins a string (or unpins with null). Ticks stay: only the string being measured changes. */
export const pin = (state: TunerState, string: number | null): TunerState => ({ ...blank(state), pinned: string, heardAt: null, crowdSince: null });

/** How the readout counts: GuitarTuna's tenths of a semitone (the default), or exact cents. */
export type Units = 'tenths' | 'cents';

/** Cents as the readout shows them. Tenths count like GuitarTuna: 1 is 1-10 cents, 2 is 11-20, sign kept. */
export const shownOff = (cents: number, units: Units) => (units === 'cents' ? cents : Math.sign(cents) * Math.ceil(Math.abs(cents) / 10));

/** Where the pegs sit on the tuner's headstock drawing. */
export type { HeadstockLayout as Headstock } from '../ui/Headstock';
