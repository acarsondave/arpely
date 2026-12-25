import { describe, expect, it } from 'vitest';
import { STANDARD, tuningNamed } from '../audio/tunings';
import { checkedLately, heardFar, startCheck, stepCheck, stringNames, worstString, type CheckState } from './tuneCheck';

const OPEN = [40, 45, 50, 55, 59, 64];

/** One pluck: `sec` of frames every 50 ms at `cents` off `midi`, from `t0`, then silence. */
function pluck(s: CheckState, midi: number, cents: number, t0: number, sec = 0.6, ref = 0) {
  for (let t = 0; t <= sec + 1e-9; t += 0.05) s = stepCheck(s, { midiFloat: midi + cents / 100, crowded: false, t: t0 + t }, STANDARD, ref);
  return stepCheck(s, { midiFloat: null, crowded: false, t: t0 + sec + 0.1 }, STANDARD, ref);
}

describe('tuning check', () => {
  it('measures each string in turn, low E first, and names the worst one past 10 cents', () => {
    let s = startCheck();
    [-4, 2, -6, -25, 3, -38].forEach((c, i) => (s = pluck(s, OPEN[i] ?? 0, c, i)));
    expect(s.at).toBe(6);
    expect(s.cents).toEqual([-4, 2, -6, -25, 3, -38]);
    expect(worstString(s.cents)).toBe(5);
    expect(worstString([-4, 2, -6, -10, 3, 9])).toBeNull();
  });

  it('leaves out the sharp attack and ignores the last string still ringing', () => {
    let s = pluck(startCheck(), 40, -30, 0);
    // The low E rings on as the A is asked for: 500 cents away, it is not the A.
    s = stepCheck(s, { midiFloat: 39.7, crowded: false, t: 1 }, STANDARD, 0);
    expect(s.ring).toEqual([]);
    // A strum is several strings, not this one.
    expect(stepCheck(s, { midiFloat: null, crowded: true, t: 1.1 }, STANDARD, 0)).toBe(s);
    s = stepCheck(s, { midiFloat: 45.4, crowded: false, t: 1.2 }, STANDARD, 0);
    s = pluck(s, 45, -30, 1.25);
    expect(s.cents.slice(0, 2)).toEqual([-30, -30]);
  });

  it('waits on a pluck too short to measure, and folds an octave-out attack', () => {
    let s = stepCheck(startCheck(), { midiFloat: 40, crowded: false, t: 0 }, STANDARD, 0);
    s = stepCheck(s, { midiFloat: null, crowded: false, t: 0.05 }, STANDARD, 0);
    expect(s.at).toBe(0);
    s = pluck(startCheck(), 52, -20, 0);
    expect(s.cents[0]).toBe(-20);
  });

  it('starts a muffled pluck over, so the next one’s sharp attack is left out', () => {
    let s = stepCheck(startCheck(), { midiFloat: 40, crowded: false, t: 0 }, STANDARD, 0);
    s = stepCheck(s, { midiFloat: null, crowded: false, t: 0.05 }, STANDARD, 0);
    // Two seconds on, a real pluck: 0.1 s of attack 40 cents sharp, then a ring 12 cents flat.
    s = stepCheck(s, { midiFloat: 40.4, crowded: false, t: 2 }, STANDARD, 0);
    s = stepCheck(s, { midiFloat: 40.4, crowded: false, t: 2.05 }, STANDARD, 0);
    s = pluck(s, 40, -12, 2.1);
    expect(s.cents[0]).toBe(-12);
  });

  it('in Drop D, the low D still ringing an octave down is not the D string', () => {
    const dropD = tuningNamed('Drop D');
    let s = { ...startCheck(), at: 2 };
    for (let t = 0; t <= 0.6; t += 0.05) s = stepCheck(s, { midiFloat: 38 - 0.3, crowded: false, t }, dropD, 0);
    expect(s.at).toBe(2);
    expect(s.ring).toEqual([]);
  });

  it('names a string a semitone or more out, but not an earlier string still ringing', () => {
    let s = pluck(startCheck(), 40, 0, 0);
    // The low E rings on as the A is asked for, then its octave and twelfth (harmonics as it fades): never named.
    for (let t = 1; t <= 1.9; t += 0.05) s = stepCheck(s, { midiFloat: (t < 1.45 ? 40 : t < 1.7 ? 52 : 59) + 0.05, crowded: false, t }, STANDARD, 0);
    expect(heardFar(s)).toBeNull();
    // The A string down at A♭, 140 cents flat: too far to measure, so the check says what it hears.
    for (let t = 2; t <= 2.4; t += 0.05) s = stepCheck(s, { midiFloat: 43.6, crowded: false, t }, STANDARD, 0);
    expect(s.at).toBe(1);
    expect(heardFar(s)).toBe(44);
    // Stray readings broken by silence never add up to a name.
    let q = { ...startCheck(), at: 1 };
    for (let t = 0; t < 2; t += 0.5) {
      q = stepCheck(q, { midiFloat: 43.6, crowded: false, t }, STANDARD, 0);
      q = stepCheck(q, { midiFloat: null, crowded: false, t: t + 0.05 }, STANDARD, 0);
    }
    expect(heardFar(q)).toBeNull();
    // Tuned up into range, the hint goes and the string measures.
    s = pluck(s, 45, -8, 3);
    expect(heardFar(s)).toBeNull();
    expect(s.cents[1]).toBe(-8);
    // B tuned down to A3 sits on the A string's octave: only the string just measured rings, so it's named.
    let b = { ...startCheck(), at: 4 };
    for (let t = 0; t <= 0.4; t += 0.05) b = stepCheck(b, { midiFloat: 57, crowded: false, t }, STANDARD, 0);
    expect(heardFar(b)).toBe(57);
  });

  it('measures against the tuner’s reference pitch', () => {
    // At A4 = 442 every target sits ~8 cents up, so a string tuned there reads in tune.
    const ref = 1200 * Math.log2(442 / 440);
    expect(pluck(startCheck(), 40, ref, 0, 0.6, ref).cents[0]).toBe(0);
    // A check kept at another A4 is no check at this one; one kept before A4 was stored counts as 440.
    const last = { at: 0, tuning: 'Standard', cents: Array(6).fill(0) as number[] };
    expect(checkedLately(last, 'Standard', 440, 1000)).toBe(true);
    expect(checkedLately({ ...last, refHz: 442 }, 'Standard', 440, 1000)).toBe(false);
  });

  it('tells low E from high e only where both strings share a letter', () => {
    expect(stringNames(STANDARD).map((n) => n.said)).toEqual(['low E', 'A', 'D', 'G', 'B', 'high e']);
    expect(stringNames(tuningNamed('Drop D')).map((n) => n.chip)).toEqual(['D', 'A', 'D', 'G', 'B', 'E']);
  });
});
