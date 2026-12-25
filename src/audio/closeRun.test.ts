import { describe, expect, it } from 'vitest';
import { ChordCounter, type Call } from './changes';
import type { Heard } from './chordHearer';
import { FORGIVE_ON, FORGIVE_WITHIN_SEC } from './closeRun';

const strike = (at: number, chord: string | null): Heard => ({ at, chord, source: 'strike' });
const play = (c: ChordCounter, heard: Heard[]): Call[] => heard.map((h) => c.hear(h));

/** A strike the engine heard close to `chord`: one string out of place, an extra open string carrying a chord tone or not. */
const close = (at: number, chord: string, toneOnly: boolean, string = 1): Heard => ({
  at,
  chord: null,
  source: 'strike',
  near: { chord, toneOnly, suspects: [{ string, midi: 45, kind: toneOnly ? 'extra' : 'wrong-note', confidence: 1 }] },
});

describe('ChordCounter, close strums', () => {
  it('counts the chord on the FORGIVE_ON-th tone-only strike in a row with the same string, never the first', () => {
    const c = new ChordCounter(['Dm'], 'clean');
    const calls = play(c, Array.from({ length: FORGIVE_ON }, (_, i) => close(i + 1, 'Dm', true)));
    expect(calls).toEqual([...Array(FORGIVE_ON - 1).fill('almost'), 'clean']);
    expect(c.forgave).toBe(true);
    expect(c.count).toBe(1);
  });

  it('never counts a wrong fret, and a different string or a wrong chord restarts the run', () => {
    const c = new ChordCounter(['Dm'], 'clean');
    play(c, [close(1, 'Dm', false), close(2, 'Dm', false), close(3, 'Dm', false), close(4, 'Dm', false)]);
    play(c, [close(5, 'Dm', true), close(6, 'Dm', true, 0), close(7, 'Dm', true), strike(8, 'C'), close(9, 'Dm', true), close(10, 'Dm', true)]);
    expect(c.count).toBe(0);
  });

  it('a new target restarts the run, though the player comes back to the same shape in time', () => {
    const c = new ChordCounter(['Dm', 'C'], 'clean');
    play(c, Array.from({ length: FORGIVE_ON - 1 }, (_, i) => close(i + 1, 'Dm', true)));
    c.ask(1);
    c.ask(0);
    expect(c.hear(close(FORGIVE_ON, 'Dm', true))).toBe('almost');
    expect(c.count).toBe(0);
  });

  it('close strikes far apart are not a run', () => {
    const c = new ChordCounter(['Dm'], 'clean');
    play(c, Array.from({ length: FORGIVE_ON }, (_, i) => close(1 + i * (FORGIVE_WITHIN_SEC + 1), 'Dm', true)));
    expect(c.count).toBe(0);
  });

  it('in changes, a close strum on the chord just credited is a repeat, and one on the other chord can complete a change', () => {
    const c = new ChordCounter(['G', 'D']);
    c.hear(strike(1, 'G'));
    expect(play(c, [close(2, 'G', true), close(3, 'D', true), close(4, 'D', true), close(5, 'D', true)])).toEqual(['repeat', 'almost', 'almost', 'changed']);
    expect(c.count).toBe(1);
  });
});
