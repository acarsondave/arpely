import { describe, expect, it } from 'vitest';
import { asEarConfig, EAR_START, firstNote, nextEar, picked, playable, secondNote, shortName, type EarConfig } from './earQuiz';

const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length] as number;
};

describe('interval ear questions', () => {
  it('singing drops the octave and "together", and never leaves an empty set', () => {
    const sing: EarConfig = { answer: 'sing', intervals: ['P8'], ways: ['together'] };
    expect(playable(sing)).toEqual({ intervals: ['P4', 'P5'], ways: ['up'] });
    expect(playable({ ...EAR_START, intervals: ['P5', 'P8'] }).intervals).toEqual(['P5', 'P8']);
    // The setup refuses on what's actually left, before playable's fallback fills it in.
    expect(picked(sing)).toEqual({ intervals: [], ways: [] });
  });

  it('plays down from the upper note and never repeats the last question', () => {
    const c: EarConfig = { answer: 'name', intervals: ['P5'], ways: ['down'] };
    const q = nextEar(c, null, seq(0, 0, 0));
    expect([firstNote(q), secondNote(q)]).toEqual([q.low + 7, q.low]);
    const again = nextEar(c, q, seq(0, 0, 0, 0, 0, 0.5));
    expect(again.low).not.toBe(q.low);
  });

  it('names a sung interval by its pitch class', () => {
    expect([shortName(7.2), shortName(5), shortName(-7), shortName(19)]).toEqual(['P5', 'P4', 'P4', 'P5']);
  });
});

describe('a stored interval ear setup', () => {
  it('keeps what it knows and drops the rest', () => {
    expect(asEarConfig({ answer: 'sing', intervals: ['P5', 'M9'], ways: ['down', 'sideways'] })).toEqual({ answer: 'sing', intervals: ['P5'], ways: ['down'] });
  });
  it('opens on the start when what was stored is not a setup', () => {
    expect(asEarConfig('broken')).toBe(EAR_START);
    expect(asEarConfig({ answer: 'hum', intervals: [], ways: [] })).toBe(EAR_START);
  });
});
