import { describe, expect, it } from 'vitest';
import { ChordCounter, type Call } from './changes';
import type { Heard } from './chordHearer';

const sustain = (at: number, chord: string): Heard => ({ at, chord, source: 'sustain' });
const play = (c: ChordCounter, heard: Heard[]): Call[] => heard.map((h) => c.hear(h));

describe('ChordCounter, matching', () => {
  const graded = (at: number, chord: string, grade: 'clean' | 'partial'): Heard => ({ at, chord, source: 'strike', grade });

  it('counts clean and partial on standard, and keeps each rep\'s grade', () => {
    const c = new ChordCounter(['G', 'C']);
    expect(play(c, [graded(1, 'G', 'partial'), graded(2, 'C', 'clean'), graded(3, 'G', 'partial')])).toEqual(['opened', 'changed', 'changed']);
    expect(c.grades).toEqual(['clean', 'partial']);
  });

  it('holds the target on strict until the chord rings clean', () => {
    const c = new ChordCounter(['G', 'C'], 'changes', 'strict');
    expect(play(c, [graded(1, 'G', 'clean'), graded(2, 'C', 'partial'), sustain(2.6, 'C'), graded(3, 'C', 'clean')])).toEqual(['opened', 'almost', 'ignored', 'changed']);
    expect(c.grades).toEqual(['clean']);
  });

  it('gives strict nothing from the ring of a strum it turned down, or from a run of close strikes', () => {
    const c = new ChordCounter(['G', 'C'], 'changes', 'strict');
    expect(play(c, [graded(1, 'G', 'clean'), graded(2, 'C', 'partial'), { ...graded(2.4, 'C', 'clean'), rise: 1 }, { ...graded(3, 'C', 'clean'), rise: 9 }])).toEqual(['opened', 'almost', 'ignored', 'changed']);
    const near = (at: number): Heard => ({ at, chord: null, source: 'strike', near: { chord: 'G', suspects: [], toneOnly: true } });
    expect(play(c, [near(4), near(5), near(6), near(7)])).toEqual(['almost', 'almost', 'almost', 'almost']);
    expect(c.grades).toEqual(['clean']);
  });

  it('counts a clean strum on strict right after a partial one it turned down, and still once per ring', () => {
    const c = new ChordCounter(['G'], 'clean', 'strict');
    expect(play(c, [graded(1, 'G', 'partial'), graded(1.3, 'G', 'clean'), graded(1.6, 'G', 'clean'), { ...graded(3, 'G', 'clean'), rise: 1 }])).toEqual(['almost', 'clean', 'repeat', 'ignored']);
    expect(c.grades).toEqual(['clean']);
  });

  it.each(['standard', 'strict'] as const)('never counts a wrong chord on %s', (matching) => {
    const c = new ChordCounter(['G', 'C'], 'changes', matching);
    play(c, [graded(1, 'G', 'clean'), graded(2, 'Am', 'clean'), graded(3, 'Em', 'partial'), graded(4, 'D', 'clean')]);
    expect(c.count).toBe(0);
  });
});
