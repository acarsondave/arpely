// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import { useChordDrill } from './chordDrill';
import { plucked } from './pluckTone.fixture';
import { RATE } from './strumTone.fixture';

// The live-mic path: blocks reach the drill through audioInput.onBlock, as from the real input.
const mic = vi.hoisted(() => ({ feed: null as ((block: Float32Array, rate: number) => void) | null, rows: [] as string[] }));
vi.mock('./browser', () => ({
  audioInput: {
    micInfo: () => null,
    onBlock: (f: (block: Float32Array, rate: number) => void) => {
      mic.feed = f;
      return () => void (mic.feed = null);
    },
  },
  inputScript: null,
}));
vi.mock('./drillRecord', () => {
  const log = {
    mark: (kind: string) => void mic.rows.push(kind),
    strum: (_h: unknown, _target: string, call: string) => void mic.rows.push(call),
    block: (_b: unknown, _r: number, _n: number, onset: boolean) => void (onset && mic.rows.push('onset')),
  };
  const rec = { log, start: () => log };
  return { useDrillRecord: () => rec };
});

const BLOCK = 1024;
const G = [3, 2, 0, 0, 0, 3];

let mounted: { unmount: () => void } | undefined;
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  mic.rows.length = 0;
  vi.useRealTimers();
});

function drill() {
  let running = true;
  const hook = mountHook(() => useChordDrill(['G', 'D'], { capo: 0, mode: 'changes', running, epoch: 0 }));
  mounted = hook;
  return {
    ...hook,
    stop: () => {
      running = false;
      hook.rerender();
    },
  };
}

/** Feeds `audio` at `rate` until `until()` holds (or it runs out); returns the blocks fed. */
function feed(audio: Float32Array, rate: number, until = () => false) {
  let i = 0;
  for (; i < audio.length && !until(); i += BLOCK) mic.feed?.(audio.subarray(i, i + BLOCK), rate);
  return i / BLOCK;
}

describe('useChordDrill on the live mic', () => {
  it('records a strum cut off by a pause as unsettled, before its stop mark', () => {
    const d = drill();
    feed(plucked(G, 1, {}, 1.6), RATE, () => mic.rows.includes('onset'));
    expect(mic.rows).toContain('onset');
    d.stop();
    expect(mic.rows.slice(-2)).toEqual(['unsettled', 'stop']);
  });

  it('hears a strum on a new mic rate as sound, though the old clock had run further', () => {
    const d = drill();
    // Eight seconds on the old clock, the strum near its end.
    const late = new Float32Array(RATE * 8);
    late.set(plucked(G, 1, {}, 1.6).subarray(0, RATE), RATE * 6);
    feed(late, RATE);
    act(() => vi.advanceTimersByTime(5250));
    // The mic comes back at 48 kHz: a strum one second into the new clock (the 44.1 kHz fixture, so it sounds
    // pitched up; only its onset matters here).
    const after = new Float32Array(48000 * 2);
    after.set(plucked(G, 1, {}, 1.6).subarray(0, 48000), 48000);
    feed(after, 48000);
    act(() => vi.advanceTimersByTime(2250));
    expect(d.current().quiet).toBe(false);
  });
});
