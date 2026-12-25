/**
 * The note circle as questions. The circle is the twelve notes in a loop; a player learns the
 * naturals first, so for now every question and every answer is a natural (a tray of
 * seven). "After F" is the next natural round the loop (G), "Before C" the one behind it (B).
 */

export const NATURALS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
export type Natural = (typeof NATURALS)[number];

/** The twelve steps of the loop from C, as the circle draws them. */
export const CIRCLE = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;

export type Question = { ask: string; from: Natural; dir: 1 | -1; answer: Natural };

const step = (n: Natural, dir: 1 | -1): Natural => NATURALS[(NATURALS.indexOf(n) + dir + NATURALS.length) % NATURALS.length] as Natural;

export function question(from: Natural, dir: 1 | -1): Question {
  return { ask: `${dir === 1 ? 'After' : 'Before'} ${from}`, from, dir, answer: step(from, dir) };
}

/**
 * The next question, never the one just asked: the same prompt twice in a row reads as the screen
 * not having moved on. `rand` is injectable so tests can pin the sequence.
 */
export function nextQuestion(prev: Question | null, rand: () => number = Math.random): Question {
  for (;;) {
    const from = NATURALS[Math.floor(rand() * NATURALS.length) % NATURALS.length] as Natural;
    const dir: 1 | -1 = rand() < 0.5 ? 1 : -1;
    const q = question(from, dir);
    if (!prev || q.ask !== prev.ask) return q;
  }
}

/** Where a note sits on the circle (0 = C at the top), for drawing the step between question and answer. */
export const circleIndex = (n: string) => CIRCLE.indexOf(n as (typeof CIRCLE)[number]);
