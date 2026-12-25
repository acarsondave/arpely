/* The tuner's and the tuning check's pitch takes, as the scripted mic plays them. */
import { noisyPluck } from '../audio/pluck';
import type { InputScript } from '../audio/scripted';

/** A string held for `sec` at `cents` off its open pitch, as pitch frames every 50 ms from `t0`. */
const held = (midi: number, cents: number, t0: number, sec = 0.6) => Array.from({ length: Math.round(sec / 0.05) + 1 }, (_, i) => ({ midiFloat: midi + cents / 100, crowded: false, t: t0 + i * 0.05 }));
/* Standard tuning, low to high: E2 A2 D3 G3 B3 E4. */
const OPEN = [40, 45, 50, 55, 59, 64];
// Each string rings long enough to settle after the 150 ms string switch.
const TUNED_HALF = [...held(40, 1, 0), ...held(50, -2, 1, 0.8), ...held(55, 9, 2, 0.2), ...held(45, -13, 3, 0.2)];
/** A strum: several strings ring long enough (0.3 s) for the tuner to say so; a pick's attack is shorter. */
const STRUM = Array.from({ length: 7 }, (_, i) => ({ midiFloat: null, crowded: true, t: 4 + i * 0.05 }));
/** Each string plucked once, noisily, two seconds apart; played in real time (`pitchPaced`). */
const PLUCKS = OPEN.flatMap((m, i) => noisyPluck(m, [-30, 12, 0, 45, -48, 20][i] ?? 0, i + 1, 0.5 + i * 2.5));
export const TUNER_TAKE: Record<string, NonNullable<InputScript['pitch']>> = {
  auto: TUNED_HALF,
  crowded: [...TUNED_HALF, ...STRUM],
  done: [...OPEN.flatMap((m, i) => held(m, 0, i, 0.8)), { midiFloat: null, crowded: false, t: 7 }],
  pluck: PLUCKS,
  requesting: [],
  blocked: [],
};
/** The tuning check's takes: each string plucked once in turn, rung out, then silence. */
const plucked = (cents: number[]) => cents.flatMap((c, i) => [...held(OPEN[i] ?? 40, c, i, 0.6), { midiFloat: null, crowded: false, t: i + 0.8 }]);
export const TUNE_TAKE: Record<string, NonNullable<InputScript['pitch']>> = {
  listen: plucked([-4, 2, -6]),
  off: plucked([-4, 2, -6, -25, 3, -8]),
  ok: plucked([-4, 2, -6, -3, 3, -8]),
};
