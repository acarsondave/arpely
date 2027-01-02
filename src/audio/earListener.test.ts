import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Held } from '../ear/turn';
import type { BlockListener } from './analysis';
import { EarListener } from './earListener';
import { liftOf } from './earNotes';

const RATE = 48_000;
const BLOCK = 1024;

/** A microphone fed by hand, on a clock the page shares. */
function room() {
  let listener: BlockListener | null = null;
  let sec = 0;
  const input = {
    get clock() {
      return { now: () => sec, sampleRate: RATE, click: () => {}, latency: 0 } as never;
    },
    onBlock(l: BlockListener) {
      listener = l;
      return () => void (listener = null);
    },
  };
  return {
    input,
    /** Sound made of `partials` at `midi`, for `len` seconds; silence without one. */
    sing(midi: number | null, len: number, { fall = 0 } = {}) {
      const hz = midi === null ? 0 : 440 * 2 ** ((midi - 69) / 12);
      for (let n = 0; n < len * RATE; n += BLOCK) {
        const block = Float32Array.from({ length: BLOCK }, (_, i) => {
          const t = (n + i) / RATE;
          // A voice wavers and holds its level; a string is steady and fades.
          const wobble = fall ? 0 : 0.35 * Math.sin(2 * Math.PI * 5.3 * t) / (2 * Math.PI * 5.3);
          const env = Math.min(1, t * (fall ? 400 : 12)) * Math.exp(-fall * t);
          return midi === null ? 0 : 0.12 * env * [1, 0.6, 0.4, 0.25].reduce((sum, a, k) => sum + a * Math.sin(2 * Math.PI * hz * (k + 1) * (t + wobble * 0.06)), 0);
        });
        listener?.(block, RATE, sec);
        sec += BLOCK / RATE;
        vi.advanceTimersByTime((BLOCK / RATE) * 1000);
      }
    },
  };
}

describe('EarListener', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['performance', 'setTimeout'] }));
  afterEach(() => void vi.useRealTimers());

  it('passes on the note that is held, as the same growing object, counted from the capo', () => {
    const { input, sing } = room();
    const ears = new EarListener(input, { up: 2, refHz: 440 });
    const seen: (Held | null)[] = [];
    ears.hear({ held: (n) => seen.push(n) });
    sing(52, 1);
    const notes = new Set(seen.filter((n) => n !== null));
    expect(notes.size).toBe(1);
    const [note] = notes;
    expect(note?.midi).toBeCloseTo(50, 0);
    expect(note?.sec).toBeGreaterThan(0.5);
  });

  it('hears nothing of the app’s own sound, and has forgotten it after', () => {
    const { input, sing } = room();
    const ears = new EarListener(input, { up: 0, refHz: 440 });
    const seen: (Held | null)[] = [];
    ears.hear({ held: (n) => seen.push(n) });
    ears.deafFor(1);
    sing(45, 1.2);
    expect(ears.deaf).toBe(true);
    expect(seen).toEqual([]);
    sing(null, 0.3);
    expect(ears.deaf).toBe(false);
    sing(52, 1);
    expect(new Set(seen.filter((n) => n !== null).map((n) => Math.round(n.midi)))).toEqual(new Set([52]));
  });

  it('stays deaf while a sound is still on its way to the speaker', () => {
    const { input, sing } = room();
    const ears = new EarListener(input, { up: 0, refHz: 440 });
    const held = vi.fn();
    ears.hear({ held });
    ears.deafFor(Infinity);
    sing(45, 2);
    expect(held).not.toHaveBeenCalled();
  });

  it('reports a picked string once, by its fret', () => {
    const { input, sing } = room();
    const ears = new EarListener(input, { up: 3, refHz: 440 });
    const picked = vi.fn();
    ears.hear({ picked, guitarNext: () => true });
    sing(55, 1, { fall: 3 });
    sing(null, 0.4);
    expect(picked.mock.calls).toEqual([[52]]);
  });

  it('takes no note he was still singing when the guitar’s turn came, and the string struck after it', () => {
    for (const before of [0.1, 0.2, 0.3, 0.5]) {
      const { input, sing } = room();
      const picked = vi.fn();
      const from = performance.now() + before * 1000;
      new EarListener(input, { up: 0, refHz: 440 }).hear({ picked, guitarNext: () => performance.now() >= from });
      // Steady, as this voice reads as a string.
      sing(49, before + 0.6, { fall: 1 });
      sing(null, 0.3);
      expect(picked).not.toHaveBeenCalled();
      sing(60, 0.8, { fall: 3 });
      sing(null, 0.3);
      expect(picked.mock.calls).toEqual([[60]]);
    }
  });

  it('records each held note once, as a string or a voice, and the one cut off when it stops', () => {
    const { input, sing } = room();
    const event = vi.fn();
    const ears = new EarListener(input, { up: 0, refHz: 440 }, () => ({ event }));
    const stop = ears.hear({ guitarNext: () => true, picked: () => undefined });
    sing(55, 1, { fall: 3 });
    sing(null, 0.4);
    expect(event.mock.calls).toEqual([[expect.objectContaining({ kind: 'held', as: 'string' })]]);
    sing(52, 1);
    stop();
    expect(event).toHaveBeenCalledTimes(2);
    expect((event.mock.calls[1]?.[0] as { midi: number }).midi).toBeCloseTo(52, 0);
  });

  it('doesn’t call a short note a string when nothing took it for one', () => {
    const { input, sing } = room();
    const event = vi.fn();
    new EarListener(input, { up: 0, refHz: 440 }, () => ({ event })).hear({ held: () => undefined });
    sing(52, 0.16);
    sing(null, 0.4);
    expect(event.mock.calls).toEqual([[expect.objectContaining({ kind: 'held', voice: 0.5, as: 'neither' })]]);
  });

  it('records by the singing rule where singing is asked for: too short is neither, a sure string is a string', () => {
    const { input, sing } = room();
    const event = vi.fn();
    new EarListener(input, { up: 0, refHz: 440 }, () => ({ event })).hear({ held: () => undefined, guitarNext: () => false });
    sing(55, 0.3, { fall: 3 });
    sing(null, 0.4);
    sing(55, 1, { fall: 3 });
    sing(null, 0.4);
    expect(event.mock.calls).toEqual([[expect.objectContaining({ as: 'neither' })], [expect.objectContaining({ as: 'string' })]]);
  });

  it('stops listening when told to', () => {
    const { input, sing } = room();
    const held = vi.fn();
    new EarListener(input, { up: 0, refHz: 440 }).hear({ held })();
    sing(52, 0.6);
    expect(held).not.toHaveBeenCalled();
  });
});

describe('liftOf', () => {
  it('lifts low notes for a phone speaker and leaves high ones alone', () => {
    for (const kind of ['acoustic', 'nylon', 'electric'] as const) {
      expect(liftOf(kind, 42).shelf).toBeGreaterThan(8);
      expect(liftOf(kind, 76).shelf).toBeLessThan(3);
    }
    expect(liftOf('acoustic', 30)).toEqual(liftOf('acoustic', 40));
    expect(liftOf('acoustic', 99)).toEqual(liftOf('acoustic', 84));
  });
});
