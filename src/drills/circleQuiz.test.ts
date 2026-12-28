import { expect, it } from 'vitest';
import { askOf, isRight, NONE, question, STAGES } from './circleQuiz';

const answer = (id: string) => `${askOf(question(id))}: ${question(id).answer}`;

it('has no note between B and C or E and F, and one between every other pair of letters', () => {
  const gaps = STAGES.flat().filter((id) => id.startsWith('gap')).map(answer);
  // The two with nothing between are the first questions a player ever meets.
  expect(gaps).toEqual([`Between E and F: ${NONE}`, `Between B and C: ${NONE}`, 'Between C and D: C♯', 'Between D and E: D♯', 'Between F and G: F♯', 'Between G and A: G♯', 'Between A and B: A♯']);
  expect(STAGES[0]).toHaveLength(2);
});

it('steps through all twelve notes both ways, in sharps going up and flats coming down', () => {
  expect(['next:up:0', 'next:up:4', 'next:up:11', 'next:up:6'].map(answer)).toEqual(['After C: C♯', 'After E: F', 'After B: C', 'After F♯: G']);
  expect(['previous:down:0', 'previous:down:5', 'previous:down:2', 'previous:down:3'].map(answer)).toEqual(['Before C: B', 'Before F: E', 'Before D: D♭', 'Before E♭: D']);
  expect(['semitone:up:11', 'semitone:down:9', 'tone:up:4', 'tone:down:0', 'tone:up:10'].map(answer)).toEqual(['Semitone above B: C', 'Semitone below A: A♭', 'Tone above E: F♯', 'Tone below C: B♭', 'Tone above A♯: C']);
  expect(['same:up:1', 'same:down:1'].map(answer)).toEqual(['Same as C♯: D♭', 'Same as D♭: C♯']);
});

it('takes either name of a note, but asked for the other name it wants that one', () => {
  expect(isRight(question('next:up:0'), 'D♭')).toBe(true);
  expect(isRight(question('gap:up:0'), 'D♭')).toBe(true);
  expect(isRight(question('same:up:1'), 'C♯')).toBe(false);
  expect(isRight(question('same:up:1'), 'D♭')).toBe(true);
});

it('counts a sharp where there is none as the mistake it is', () => {
  expect(isRight(question('next:up:4'), 'E♯')).toBe(false);
  expect(isRight(question('gap:up:4'), 'E♯')).toBe(false);
  expect(isRight(question('gap:up:4'), 'F')).toBe(false);
  expect(isRight(question('gap:up:0'), NONE)).toBe(false);
});

it('asks every question once, with an answer that can be named', () => {
  const ids = STAGES.flat();
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toHaveLength(89);
  for (const id of ids) expect(isRight(question(id), question(id).answer)).toBe(true);
});
