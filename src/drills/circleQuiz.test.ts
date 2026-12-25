import { describe, expect, it } from 'vitest';
import { circleIndex, nextQuestion, question } from './circleQuiz';

describe('note circle questions', () => {
  it('steps round the naturals both ways, wrapping at the ends', () => {
    expect(question('F', 1).answer).toBe('G');
    expect(question('G', 1).answer).toBe('A');
    expect(question('E', 1).answer).toBe('F');
    expect(question('C', -1).answer).toBe('B');
    expect(question('A', -1).answer).toBe('G');
    expect(question('F', 1).ask).toBe('After F');
    expect(question('C', -1).ask).toBe('Before C');
  });

  it('never asks the same question twice in a row', () => {
    // The first draw repeats the previous question; the next one must differ.
    const draws = [5 / 7, 0.1, 5 / 7, 0.1, 0, 0.9];
    const rand = () => draws.shift() ?? 0;
    const q = nextQuestion(question('F', 1), rand);
    expect(q.ask).not.toBe('After F');
    expect(q.ask).toBe('Before A');
  });

  it('places notes on the circle with C at the top', () => {
    expect(circleIndex('C')).toBe(0);
    expect(circleIndex('F')).toBe(5);
    expect(circleIndex('G')).toBe(7);
  });
});
