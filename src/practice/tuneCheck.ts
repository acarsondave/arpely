import type { HeardPitch } from '../audio/pitch';
import { centsFrom, median, midiOf, REF_DEFAULT, type Tuning } from '../audio/tunings';
import type { DrillKind } from '../store/model';
import type { Prefs } from '../store/prefTypes';

/* The tuning check before an ear or notes drill: one pluck per string, low E first. It measures,
   it doesn't detect: each string's pitch is already named by the engine, this only reads how far off it sits. */

/** Ear and notes drills: their notes are named by pitch, so drifted strings are checked before them. */
export const TUNES: ReadonlySet<DrillKind> = new Set(['finder', 'playback', 'scales', 'spider']);
/** A check that found every string in, this recently and in this tuning, isn't asked for again. */
const FRESH_MS = 20 * 60_000;
export const checkedLately = (last: Prefs['tuneCheck'] | undefined, tuning: string, refHz: number, now: number) =>
  !!last && last.tuning === tuning && (last.refHz ?? REF_DEFAULT) === refHz && now - last.at < FRESH_MS && last.cents.every((c) => c !== null && Math.abs(c) <= OFF_BY);

/** Beyond this many cents a string is worth tuning before the drill. */
export const OFF_BY = 10;
/** A reading further than this from the string asked for is another string still ringing, not this one. */
const NEAR = 100;
/** The pluck's attack reads sharp: the first frames are left out of the measure. */
const ATTACK_SEC = 0.1;
/** A gap this long between readings starts a new pluck: a muffled one isn't stitched onto the next. */
const GAP_SEC = 0.15;
/** Enough of the ring to measure: a string moves on once this much of it is heard. */
const MEASURE_SEC = 0.4;
const MIN_FRAMES = 4;

export type CheckState = {
  /** The string asked for, low E = 0; 6 once every string is in. */
  at: number;
  /** Each string's cents off, low E first; null until measured. */
  cents: (number | null)[];
  /** The asked string's frames so far: cents off, at reading times. */
  ring: { c: number; t: number }[];
  /** A steady note too far from the asked string to measure (a semitone or more out), and how many frames in a row read it. */
  far: { midi: number; n: number; t: number } | null;
};

export const startCheck = (): CheckState => ({ at: 0, cents: Array(6).fill(null) as null[], ring: [], far: null });

/** The far-off note the check keeps hearing, once it has held long enough to name; else null. */
export const heardFar = (s: CheckState) => (s.far && s.far.n >= MIN_FRAMES ? s.far.midi : null);

/** The ring's measure once it has enough frames past the attack, else null. */
function measure(ring: CheckState['ring']): number | null {
  const first = ring[0];
  if (!first) return null;
  const body = ring.filter((f) => f.t - first.t >= ATTACK_SEC).map((f) => f.c);
  return body.length >= MIN_FRAMES ? Math.round(median(body)) : null;
}

const settle = (s: CheckState, c: number): CheckState => ({ at: s.at + 1, cents: s.cents.map((x, i) => (i === s.at ? c : x)), ring: [], far: null });

/** Folds one pitch frame in. `refCents` shifts every target when A4 isn't 440, as the tuner does. */
export function stepCheck(s: CheckState, p: HeardPitch, tuning: Tuning, refCents: number): CheckState {
  const name = tuning.strings[s.at];
  if (name === undefined || p.crowded) return s;
  if (p.midiFloat === null) {
    // The ring died early: what was heard past the attack still counts, else the next pluck starts afresh.
    // Silence also ends a far note's run: stray notes across gaps never add up to a name.
    const c = measure(s.ring);
    return c === null ? (s.ring.length || s.far ? { ...s, ring: [], far: null } : s) : settle(s, c);
  }
  const off = centsFrom(p.midiFloat, midiOf(name), refCents);
  // A pluck's attack can read an octave high; that folds down, as in the tuner. Only the strings already
  // asked for can still be ringing, and they sit lower, so folding down never takes one of them in.
  const c = off >= 1200 - NEAR ? off - 1200 : off;
  if (Math.abs(c) > NEAR) {
    // An earlier string still ringing is not news, nor the last one's octave, twelfth or double octave as it
    // fades. Only the last one's: an older string's partials can be exactly where a detuned string sits (B down
    // at A3 is the A string's octave). Any other steady note is this string a semitone or more out.
    const midi = Math.round(p.midiFloat - refCents / 100);
    const near = (e: string, h: number) => Math.abs(centsFrom(p.midiFloat as number, midiOf(e) + h, refCents)) <= NEAR;
    const ringing = tuning.strings.slice(0, s.at).some((e, i) => (i === s.at - 1 ? [0, 12, 19, 24] : [0]).some((h) => near(e, h)));
    if (ringing) return s;
    const held = s.far?.midi === midi && p.t - s.far.t <= GAP_SEC;
    return { ...s, far: { midi, n: held && s.far ? s.far.n + 1 : 1, t: p.t } };
  }
  const last = s.ring.at(-1);
  const ring = [...(last && p.t - last.t > GAP_SEC ? [] : s.ring), { c, t: p.t }];
  const first = ring[0] as { t: number };
  const done = p.t - first.t >= MEASURE_SEC ? measure(ring) : null;
  return done === null ? { ...s, ring, far: null } : settle(s, done);
}

/** The string furthest beyond OFF_BY, or null when every measured string is close enough. */
export function worstString(cents: readonly (number | null)[]): number | null {
  let worst: number | null = null;
  cents.forEach((c, i) => {
    if (c === null || Math.abs(c) <= OFF_BY) return;
    if (worst === null || Math.abs(c) > Math.abs(cents[worst] ?? 0)) worst = i;
  });
  return worst;
}

/** "25 cents flat", "12 cents sharp". */
export const offWords = (c: number) => `${Math.abs(c)} cents ${c < 0 ? 'flat' : 'sharp'}`;

/** Each string's chip letter and spoken name; a top string sharing the bottom's letter is the lower-case "high e". */
export function stringNames(tuning: Tuning): { chip: string; said: string }[] {
  const letters = tuning.strings.map((s) => s.slice(0, -1));
  const twin = letters[0] === letters[5];
  return letters.map((l, i) => (twin && i === 0 ? { chip: l, said: `low ${l}` } : twin && i === 5 ? { chip: l.toLowerCase(), said: `high ${l.toLowerCase()}` } : { chip: l, said: l }));
}
