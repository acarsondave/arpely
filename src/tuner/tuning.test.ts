import { describe, expect, it } from 'vitest';
import { allTuned, pin, refCentsOf, shownOff, startTuner, step, type Reading, type TunerState } from './tuning';
import { midiOf, STANDARD, TUNINGS } from '../audio/tunings';
import { noisyPluck } from '../audio/pluck';

const frames = (midi: number, cents: number, t0: number, sec: number): Reading[] =>
  Array.from({ length: Math.round(sec / 0.05) + 1 }, (_, i) => ({ midiFloat: midi + cents / 100, crowded: false, t: t0 + i * 0.05 }));
const play = (rs: Reading[], s: TunerState = startTuner(), ref = 0) => rs.reduce((acc, r) => step(acc, r, STANDARD, ref), s);
/** Every state the screen would draw, one per reading. */
const trace = (rs: Reading[]) => {
  const out: TunerState[] = [];
  rs.reduce((acc, r) => {
    const next = step(acc, r, STANDARD, 0);
    out.push(next);
    return next;
  }, startTuner());
  return out;
};
/** How many times the named string changes (null to a string counts as the first showing). */
const changes = (states: TunerState[]) => states.reduce((n, s, i) => (s.now !== (states[i - 1]?.now ?? null) ? n + 1 : n), 0);

describe('tuner', () => {
  it('names strings with flats', () => {
    expect(TUNINGS.find((t) => t.name === 'Half step down')?.strings.map(midiOf)).toEqual([39, 44, 49, 54, 58, 63]);
  });

  it('measures against the nearest string and says which way to turn', () => {
    const s = play(frames(45, -13, 0, 0.2));
    expect(s.now).toBe(1);
    expect(s.cents).toBe(-13);
    expect(s.marks[1]).toEqual({ s: 'none' });
  });

  it('ticks a string only after it holds in the band', () => {
    expect(play(frames(40, 2, 0, 0.3)).marks[0]).toEqual({ s: 'none' });
    expect(play(frames(40, 2, 0, 0.7)).marks[0]).toEqual({ s: 'ok' });
  });

  it('ignores one wild frame', () => {
    const rs = frames(50, 0, 0, 0.2);
    rs.splice(2, 0, { midiFloat: 50.4, crowded: false, t: 0.11 });
    expect(play(rs).cents).toBe(0);
  });

  it('forgets a string left out of tune, and keeps a tuned one ticked even played again off', () => {
    const s = play([...frames(55, 9, 0, 0.8), ...frames(45, 0, 1, 0.8), ...frames(50, 9, 2, 0.8), ...frames(45, 30, 3, 0.8)]);
    expect(s.marks.map((m) => m.s)).toEqual(['none', 'ok', 'none', 'none', 'none', 'none']);
  });

  it('shows no pitch while several strings keep ringing', () => {
    const strum = Array.from({ length: 7 }, (_, i) => ({ midiFloat: null, crowded: true, t: 1 + i * 0.05 }));
    expect(play([...frames(45, -13, 0, 0.2), ...strum])).toMatchObject({ crowded: true, now: null, cents: null });
  });

  it("rides through a pick's crowded attack", () => {
    const s = play([...frames(45, -13, 0, 0.2), { midiFloat: null, crowded: true, t: 0.25 }, ...frames(45, -13, 0.3, 0.1)]);
    expect(s).toMatchObject({ crowded: false, now: 1, cents: -13 });
  });

  it('holds the last note through silence, and clears once every string is tuned', () => {
    const gap = (t: number): Reading => ({ midiFloat: null, crowded: false, t });
    const tuned = play(frames(45, -13, 0, 0.2));
    expect(play([gap(0.5), gap(3)], tuned)).toMatchObject({ now: 1, cents: -13 });
    // After the hold, the next string shows at once instead of waiting out a switch.
    expect(play([gap(0.5), gap(1), ...frames(50, 4, 1.2, 0.1)], tuned)).toMatchObject({ now: 2 });
    const all = play(STANDARD.strings.flatMap((s, i) => frames(midiOf(s), 0, i, 0.8)));
    expect(play([gap(6), gap(7)], all)).toMatchObject({ now: null, cents: null });
  });

  it('keeps its name halfway between two strings, and takes the next one in two frames', () => {
    // E2 is 40 and A2 is 45: 42.5 is as near to both, and a real reading wobbles by a cent or two.
    const wobble = Array.from({ length: 40 }, (_, i) => ({ midiFloat: 42.5 + (i % 2 ? 0.02 : -0.02), crowded: false, t: 0.5 + i * 0.01 }));
    expect(changes(trace([...frames(40, 0, 0, 0.4), ...wobble]))).toBe(1);
    const s = play(frames(40, 0, 0, 0.4));
    expect(play([{ midiFloat: 45, crowded: false, t: 0.41 }], s).now).toBe(0);
    expect(play([0.41, 0.42].map((t) => ({ midiFloat: 45, crowded: false, t })), s).now).toBe(1);
  });

  it('fades the green when the string is no longer heard, and brings it back with the next reading', () => {
    const gap = (t: number): Reading => ({ midiFloat: null, crowded: false, t });
    const green = play(frames(45, 1, 0, 0.6));
    expect(play([gap(0.7), gap(2)], green)).toMatchObject({ steady: true });
    const faded = play([gap(0.7), gap(2.2)], green);
    expect(faded).toMatchObject({ now: 1, cents: 1, steady: false });
    expect(faded.marks[1]).toEqual({ s: 'ok' });
    expect(play(frames(45, 1, 3, 0.3), faded).steady).toBe(true);
  });

  it('says in tune only once steady, and keeps saying it through a small wobble', () => {
    const states = trace([...frames(40, 2, 0, 0.4), ...frames(40, 6, 0.45, 0.2)]);
    expect(states[1]?.steady).toBe(false);
    expect(states.at(-1)).toMatchObject({ steady: true });
    expect(play(frames(40, 15, 1, 0.5), states.at(-1)).steady).toBe(false);
  });

  it('does not blink at the edge of the band before it is steady', () => {
    const wobble = Array.from({ length: 12 }, (_, i) => ({ midiFloat: 40 + (i % 2 ? 0.045 : 0.06), crowded: false, t: i * 0.05 }));
    const bands = trace(wobble).slice(4).map((s) => s.inBandSince !== null);
    expect(bands.filter((b, i) => i > 0 && b !== bands[i - 1])).toHaveLength(0);
  });

  it('an octave-high attack does not throw the needle to the stop', () => {
    const s = play([...frames(64, 0, 0, 0.2).map((r) => ({ ...r, midiFloat: 76 })), ...frames(64, 3, 0.25, 0.1)]);
    expect(Math.abs(s.cents ?? 99)).toBeLessThanOrEqual(5);
    // Two octaves is another string, not an attack: a pinned E2 never reads E4 as in tune.
    expect(Math.abs(play(frames(64, 0, 0, 0.8), pin(startTuner(), 0)).cents ?? 0)).toBeGreaterThan(50);
  });

  it('needs a second frame to name a first note, and leaves a string that never settled unticked', () => {
    expect([0, 0.05].map((sec) => play(frames(40, 0, 0, sec)).now)).toEqual([null, 0]);
    const left = play([...frames(40, 2, 0, 0.2), ...frames(45, 0, 0.3, 0.3)]);
    expect(left.marks[0]).toEqual({ s: 'none' });
  });

  it('a noisy pluck names its string once, with no blank flicker', () => {
    for (const [seed, midi, cents] of [[1, 40, -30], [2, 45, 12], [3, 50, 0], [4, 55, 45], [5, 59, -48], [6, 64, 20]] as const) {
      const states = trace(noisyPluck(midi, cents, seed));
      expect(changes(states), `seed ${seed}`).toBeLessThanOrEqual(1);
      expect(states.at(-1)?.now, `seed ${seed}`).toBe(STANDARD.strings.map(midiOf).indexOf(midi));
    }
  });

  it('measures a pinned string even when the pitch is nearer another', () => {
    const s = play(frames(47, 0, 0, 0.2), pin(startTuner(), 1));
    expect(s.now).toBe(1);
    expect(s.cents).toBe(200);
  });

  it('pinning keeps the ticks', () => {
    const tuned = play(frames(40, 0, 0, 0.6));
    expect(pin(tuned, 3).marks[0]).toEqual({ s: 'ok' });
  });

  it('measures against the chosen reference', () => {
    // A string tuned to A4 = 442 reads in tune when the reference is 442, about 8 cents sharp at 440.
    const shift = refCentsOf(442);
    expect(play(frames(45, shift, 0, 0.2), startTuner(), shift).cents).toBe(0);
    expect(play(frames(45, shift, 0, 0.2)).cents).toBe(8);
  });

  it('is done when all six settle', () => {
    const s = play([40, 45, 50, 55, 59, 64].flatMap((m, i) => frames(m, 0, i, 0.8)));
    expect(allTuned(s)).toBe(true);
  });
});

describe('readout units', () => {
  it('counts tenths of a semitone like GuitarTuna', () => {
    const table: [number, number][] = [[0, 0], [1, 1], [10, 1], [11, 2], [20, 2], [21, 3], [50, 5], [-1, -1], [-10, -1], [-11, -2], [-30, -3], [-31, -4]];
    for (const [cents, tenths] of table) expect(shownOff(cents, 'tenths'), `${cents}¢`).toBe(tenths);
  });

  it('shows exact cents when precise', () => {
    expect(shownOff(-13, 'cents')).toBe(-13);
  });
});
