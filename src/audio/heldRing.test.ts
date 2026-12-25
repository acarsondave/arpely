import { describe, expect, it } from 'vitest';
import { StrumListener, type StrumEvidence } from 'ear-engine';
import { ChordHearer } from './chordHearer';
import { plucked } from './pluckTone.fixture';
import { RATE } from './strumTone.fixture';

const BLOCK = 1024;
const CANDIDATES = ['E', 'A', 'D', 'G', 'C', 'Em', 'Am', 'Dm'];
// Frets low E to high e, -1 muted.
const G = [3, 2, 0, 0, 0, 3];
const D = [-1, -1, 0, 2, 3, 2];
const DM_WITH_LOW_E = [0, -1, 0, 2, 3, 1];

type Stream = { push(block: ArrayLike<number>): StrumEvidence[]; checkpointCount: number };

/** Every window the listener gives for the strike of one plucked `grip`, or for its last re-check while it rings. */
function windowsOf(grip: number[], sustain: boolean): StrumEvidence[] {
  const l = new StrumListener({ sampleRate: RATE });
  const audio = plucked(grip, 1, {}, 1.6);
  const all: StrumEvidence[] = [];
  for (let i = 0; i < audio.length; i += BLOCK) all.push(...l.push(audio.subarray(i, i + BLOCK)));
  const one = sustain ? all.findLast((w) => w.sustain) : all.find((w) => !w.sustain);
  if (!one) throw new Error('the listener found no such window');
  return all.filter((w) => w.onsetTime === one.onsetTime);
}

/**
 * The listener's real windows, replayed at chosen times: a G's re-check ending at 1 s, then a strike of `grip` (if any)
 * beginning at `strikeAt`. Gives what the hearer reported and what it left to the diagnostics file, up to `until`.
 */
function replay(grip: number[] | null, strikeAt = 0, until = 2) {
  const h = new ChordHearer(CANDIDATES);
  h.hear(new Float32Array(BLOCK), RATE);
  const move = (ws: StrumEvidence[], by: number) => ws.map((w) => ({ ...w, onsetTime: w.onsetTime + by, time: w.time + by }));
  const ring = windowsOf(G, true);
  const strike = grip ? windowsOf(grip, false) : [];
  const queue = [...move(ring, 1 - (ring[0]?.time ?? 0)), ...move(strike, strikeAt - (strike[0]?.onsetTime ?? 0))].sort((a, b) => a.time - b.time);
  const push = () => queue.splice(0, queue.filter((w) => w.time <= h.time).length);
  // Swaps the private listener: rename `listener` in chordHearer.ts and this cast needs the new name.
  (h as unknown as { listener: Stream }).listener = { push, checkpointCount: new StrumListener({ sampleRate: RATE }).checkpointCount };
  const heard: string[] = [], unsettled: string[] = [];
  let last = 0;
  while (h.time < until) {
    for (const x of h.hear(new Float32Array(BLOCK), RATE)) {
      heard.push(`${x.chord} ${x.source}`);
      last = h.time;
    }
    unsettled.push(...h.unsettled.map((x) => `${x.chord} ${x.source}`));
  }
  return { h, heard, unsettled, last };
}

// The listener re-checks a ringing chord every half second, and can do it just as the next strum begins.
describe('a ringing chord re-checked as a strum begins', { timeout: 30_000 }, () => {
  it('is left to the diagnostics file when that strum is another chord', () => {
    expect(replay(D, 0.98)).toMatchObject({ heard: ['D strike'], unsettled: ['G sustain'] });
  });

  it('is reported, and first, when that strum is the same chord', () => {
    expect(replay(G, 0.98)).toMatchObject({ heard: ['G sustain', 'G strike'], unsettled: [] });
  });

  it('is reported when that strum is one the engine refuses', () => {
    expect(replay(DM_WITH_LOW_E, 0.98)).toMatchObject({ heard: ['G sustain', 'null strike'], unsettled: [] });
  });

  // Onsets are exact to about 0.06 s. These two strikes are both still open when the hold runs out, so only the first keeps the ring waiting.
  it('waits for a strum that may have begun in its window, however late it settles', () => {
    expect(replay(D, 1.05)).toMatchObject({ heard: ['D strike'], unsettled: ['G sustain'] });
  });

  it('is reported when the next strum begins after its window', () => {
    expect(replay(D, 1.07)).toMatchObject({ heard: ['G sustain', 'D strike'], unsettled: [] });
  });

  it('is reported within a quarter second when no strum follows', () => {
    const { heard, last } = replay(null);
    expect(heard).toEqual(['G sustain']);
    expect(last).toBeLessThan(1.25);
  });

  it('comes back on flush while it is still held, once', () => {
    const { h, heard } = replay(null, 0, 1.1);
    expect(heard).toEqual([]);
    expect(h.flush()).toEqual([expect.objectContaining({ chord: 'G', source: 'sustain' })]);
    expect(h.flush()).toEqual([]);
  });
});
