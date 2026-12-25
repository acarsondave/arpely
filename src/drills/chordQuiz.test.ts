import { describe, expect, it } from 'vitest';
import { answerStep, asQuizStanding, levelOf, nextPool, nextQuestion, START, voicing } from './chordQuiz';

const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length] as number;
};

describe('ear quiz questions', () => {
  it('asks major or minor first, and adds 7ths a level up', () => {
    expect(levelOf('chordtype', 0, null).answers).toEqual(['Major', 'Minor']);
    expect(levelOf('chordtype', 1, null).answers).toEqual(['Major', 'Minor', '7th']);
    const q = nextQuestion('chordtype', START, null, 0, [], null, seq(0)).q;
    expect(q).toMatchObject({ play: [q.item], right: 'Major' });
  });

  it('asks the next chord from the ones the player knows, F and G when too few', () => {
    expect(nextPool(['C', 'G', 'Am', 'D'])).toEqual(['G', 'Am']);
    expect(nextPool(['C', 'D'])).toEqual(['F', 'G']);
    const q = nextQuestion('nextchord', { at: 2, pips: 0, missed: [] }, ['F', 'G', 'Am'], 0, [], null, seq(0, 0)).q;
    expect(q.play).toEqual(['C', 'G', 'F']);
    expect(q.right).toBe('F');
  });

  it('brings a missed item back once its turn comes, ahead of the rest', () => {
    const again = [{ item: 'Em', due: 3 }];
    expect(nextQuestion('chordtype', START, null, 2, again, null, seq(0)).q.item).not.toBe('Em');
    expect(nextQuestion('chordtype', START, null, 3, again, null, seq(0))).toMatchObject({ q: { item: 'Em' }, again: [] });
  });

  it('raises after five right, eases after two wrong, and keeps what was missed until it is got right', () => {
    let s = { at: 0, pips: 4, missed: [] as string[] };
    s = answerStep(s, 'chordtype', 0, 'C', true).standing;
    expect(s).toEqual({ at: 1, pips: 0, missed: [] });
    const one = answerStep(s, 'chordtype', 0, 'E7', false);
    expect(one).toEqual({ standing: { at: 1, pips: 0, missed: ['E7'] }, wrongs: 1 });
    expect(answerStep(one.standing, 'chordtype', one.wrongs, 'Am', false).standing).toEqual({ at: 0, pips: 0, missed: ['E7', 'Am'] });
    expect(answerStep(one.standing, 'chordtype', 0, 'E7', true).standing.missed).toEqual([]);
  });

  it('reads back a stored standing, and starts over on a malformed one', () => {
    expect(asQuizStanding({ nextchord: { at: 1, pips: 2, missed: ['F', 3] } }, 'nextchord')).toEqual({ at: 1, pips: 2, missed: ['F'] });
    expect(asQuizStanding({ chordtype: { at: 5, pips: 0 } }, 'chordtype')).toEqual(START);
    expect(asQuizStanding(null, 'chordtype')).toEqual(START);
  });

  it('plays a chord from its open shape and refuses one it has no shape for', () => {
    expect(voicing('C')).toEqual([null, 48, 52, 55, 60, 64]);
    expect(() => voicing('Cmaj13')).toThrow();
    const all = [0, 1, 2].flatMap((at) => [...levelOf('chordtype', at, null).items, ...levelOf('nextchord', at, ['F', 'G', 'Am', 'Em', 'Dm']).items, 'C']);
    for (const c of all) expect(voicing(c).some((m) => m !== null)).toBe(true);
  });
});
