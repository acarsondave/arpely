import { describe, expect, it } from 'vitest';
import { newPatternTally, parseStrum, patternScore, tallyPatternStrum } from './pattern';

const FAITHFUL = parseStrum('Old faithful', 'D-DU-UDU');
const BEAT = 0.5; // 120 bpm: a slot every 0.25 s

/** Plays `bars` bars, strumming each slot `strum(slot)` ms off (null: no strum). */
function play(bars: number, strum: (slot: number) => number | null) {
  const tally = newPatternTally();
  for (let i = 0; i < bars * 8; i++) {
    const ms = strum(i);
    if (ms !== null) tallyPatternStrum(tally, FAITHFUL, i * 0.25 + ms / 1000, 0, BEAT);
  }
  return patternScore(tally, FAITHFUL, bars * 8 - 1, BEAT / 2);
}

describe('strum patterns', () => {
  it('refuses a strum that is not a bar', () => {
    expect(() => parseStrum('x', 'D-DU')).toThrow();
    expect(() => parseStrum('x', '68.D-DUDUD')).toThrow();
    expect(parseStrum('Lilt', '68.D-DUDU')).toMatchObject({ perClick: 1, group: 3 });
  });

  it('scores the pattern played in time as 100', () => {
    expect(play(4, (i) => (FAITHFUL.strokes[i % 8] === 'rest' ? null : 5))).toEqual({ percent: 100, quietUp: false });
  });

  it('counts a strum on a rest against the take', () => {
    expect(play(4, () => 5).percent).toBe(75); // 24 strokes in time of 24 + 8 rests strummed
  });

  it('says the ups are too quiet when only the downs come back', () => {
    const score = play(4, (i) => (FAITHFUL.strokes[i % 8] === 'down' ? 0 : null));
    expect(score.quietUp).toBe(true);
  });

  it('never calls the ups too quiet when strums were heard where they were not asked for', () => {
    const score = play(4, (i) => (FAITHFUL.strokes[i % 8] === 'up' ? null : 0));
    expect(score.quietUp).toBe(false);
  });
});
