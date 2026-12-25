import { describe, expect, it } from 'vitest';
import { asLadder, climb, CLEAR_PIPS, median, nextPrompt, positions, RUNGS, type Rung } from './finderQuiz';

const clean = (rung: number) => ({ found: 10, seconds: 60, medianMs: (RUNGS[rung] as Rung).budgetMs - 1 });
const poor = { found: 3, seconds: 60, medianMs: 4000 };

describe('note finder ladder', () => {
  it('asks only inside its rung, never the same place twice running', () => {
    const r = RUNGS[2] as Rung;
    const all = positions(r);
    expect(all.every((p) => r.strings.includes(p.string) && p.fret >= r.minFret && p.fret <= r.maxFret && r.notes.includes(p.midi % 12))).toBe(true);
    let prev = nextPrompt(r, null);
    for (let i = 0; i < 50; i++) {
      const p = nextPrompt(r, prev);
      expect(p.string === prev.string && p.midi === prev.midi).toBe(false);
      prev = p;
    }
  });

  it('three clean runs clear a rung; a poor run takes a pip back', () => {
    let l = { at: 0, pips: 0 };
    for (let i = 1; i < CLEAR_PIPS; i++) {
      const c = climb(l, clean(0));
      expect(c.step).toBe('pip');
      l = c.ladder;
    }
    expect(climb(l, clean(0))).toEqual({ ladder: { at: 1, pips: 0 }, step: 'cleared' });
    expect(climb(l, poor)).toEqual({ ladder: { at: 0, pips: CLEAR_PIPS - 2 }, step: 'lost' });
  });

  it('a slow median is not clean even at a good rate, and nothing played leaves the ladder', () => {
    const l = { at: 3, pips: 1 };
    expect(climb(l, { found: 12, seconds: 60, medianMs: (RUNGS[3] as Rung).budgetMs + 1 }).step).toBe('lost');
    expect(climb(l, { found: 0, seconds: 60, medianMs: null })).toEqual({ ladder: l, step: 'none' });
    expect(climb({ at: 0, pips: 0 }, poor).step).toBe('none');
  });

  it('the top rung holds at three pips', () => {
    const top = RUNGS.length - 1;
    expect(climb({ at: top, pips: 2 }, clean(top)).ladder).toEqual({ at: top, pips: CLEAR_PIPS });
  });

  it('reads a stored ladder back only when it is one', () => {
    expect(asLadder({ at: 2, pips: 1 })).toEqual({ at: 2, pips: 1 });
    expect(asLadder({ at: 99, pips: 1 })).toEqual({ at: 0, pips: 0 });
    expect(asLadder(null)).toEqual({ at: 0, pips: 0 });
    expect(median([5, 1, 3, 2])).toBe(3);
  });
});
