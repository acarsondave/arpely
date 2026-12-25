import { describe, expect, it } from 'vitest';
import { ChordCounter, STALL_SEC, type Call } from './changes';
import type { Heard } from './chordHearer';
import runs from './omc-verdicts.json';

const strike = (at: number, chord: string | null): Heard => ({ at, chord, source: 'strike' });
const sustain = (at: number, chord: string | null): Heard => ({ at, chord, source: 'sustain' });
const play = (c: ChordCounter, heard: Heard[]): Call[] => heard.map((h) => c.hear(h));

describe('ChordCounter, changes', () => {
  it('opens on either chord of the pair and counts each strike of the other one after it', () => {
    const c = new ChordCounter(['G', 'C']);
    expect(play(c, [strike(1, 'C'), strike(2, 'G'), strike(3, 'G'), strike(4, 'C')])).toEqual(['opened', 'changed', 'repeat', 'changed']);
    expect(c.count).toBe(2);
    expect(c.target).toBe('G');
  });

  it('never counts a chord left ringing across the start before a fresh strum', () => {
    const c = new ChordCounter(['G', 'C']);
    expect(play(c, [sustain(0.2, 'G'), sustain(1, 'C')])).toEqual(['ignored', 'ignored']);
    expect(c.count).toBe(0);
  });

  it('lets a decayed ring re-check credit a missed strum, but never overturn a rejected strike (D/Dm)', () => {
    const c = new ChordCounter(['D', 'Dm']);
    // Dm credited; a D strum the onset detector missed is heard from its ring.
    expect(play(c, [strike(1, 'Dm'), sustain(2.4, 'D')])).toEqual(['opened', 'changed']);
    // A strum the engine turned down, then its decayed ring passing as the chord asked for.
    expect(play(c, [strike(3, null), sustain(3.6, 'Dm')])).toEqual(['ignored', 'ignored']);
    expect(c.count).toBe(1);
  });

  it('keeps a rotation in order: off-ring and out-of-turn chords are wrong, never the nearest ring chord', () => {
    const c = new ChordCounter(['D', 'A', 'E']);
    expect(play(c, [strike(1, 'D'), strike(2, 'Am'), strike(3, 'E'), strike(4, 'A'), strike(5, 'E'), strike(6, 'D')])).toEqual(['opened', 'wrong', 'wrong', 'changed', 'changed', 'changed']);
    expect(c.count).toBe(3);
  });

  it('steps through a rotation that repeats a chord by position, not by its first place in the ring', () => {
    const c = new ChordCounter(['G', 'C', 'G', 'D']);
    expect(play(c, [strike(1, 'G'), strike(2, 'C'), strike(3, 'C'), strike(4, 'G'), strike(5, 'G'), strike(6, 'C'), strike(7, 'D'), strike(8, 'G')])).toEqual(['opened', 'changed', 'repeat', 'changed', 'repeat', 'wrong', 'changed', 'changed']);
    expect(c.count).toBe(4);
    expect(c.target).toBe('C');
  });

  it('a one-chord ring never counts a change', () => {
    const c = new ChordCounter(['G']);
    expect(play(c, [strike(1, 'G'), strike(2, 'G'), strike(3, 'G')])).toEqual(['opened', 'repeat', 'repeat']);
    expect(c.count).toBe(0);
  });

  it('says it is still listening once a strum goes unanswered for the stall time, re-armed by each verdict', () => {
    const c = new ChordCounter(['G', 'C']);
    c.hear(strike(1, 'G'));
    expect(c.stalled(1, 2)).toBe(false);
    expect(c.stalled(2, 2 + STALL_SEC - 0.1)).toBe(false);
    expect(c.stalled(2.5, 2 + STALL_SEC)).toBe(true);
    c.hear(strike(2.5, 'C'));
    expect(c.stalled(2.5, 9)).toBe(false);
  });

  // A new mic rate restarts the stream clock at 0; the old clock's last verdict must not hold the wait off.
  it('stalls on a new clock once its strums go unanswered, though the old clock had run further', () => {
    const c = new ChordCounter(['G', 'C']);
    c.hear(strike(40, 'G'));
    c.newClock();
    expect(c.stalled(1, 1 + STALL_SEC)).toBe(true);
  });
});

describe('ChordCounter, clean', () => {
  it('counts every clean strike of the shape asked for, and not a held ring', () => {
    const c = new ChordCounter(['G', 'D'], 'clean');
    expect(play(c, [strike(1, 'G'), strike(2, 'G'), sustain(3, 'G'), strike(4, 'D')])).toEqual(['clean', 'clean', 'ignored', 'wrong']);
    c.ask(1);
    expect(c.hear(strike(5, 'D'))).toBe('clean');
    expect(c.count).toBe(3);
  });
});

/**
 * The 6/7 Dec daily-fret exports carry the engine's accepts, not audio: twelve real one-minute runs.
 * daily-fret counted the opening chord as one; here the opening is where counting starts, so every run
 * lands exactly one under it. Nothing else may differ.
 */
describe('diagnostics replay', () => {
  it('counts the real one-minute runs as daily-fret did, less its opening', () => {
    const counts = runs.map(({ pair, accepts }) => {
      const c = new ChordCounter(pair);
      for (const [ms, chord, src] of accepts) c.hear({ at: Number(ms) / 1000, chord: String(chord), source: src === 'su' ? 'sustain' : 'strike' });
      return c.count;
    });
    expect(counts).toEqual(runs.map((r) => r.dailyFret - 1));
  });
});
