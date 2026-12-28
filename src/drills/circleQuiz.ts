/**
 * The note circle as questions: the twelve notes in a loop, and what lies either side of each. Every question has an id
 * the memory (recall.ts) keeps it by, and every answer is worked out from the circle.
 */

const SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'] as const;
export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
export const NOTES = SHARPS.length;
/** The answer to "Between E and F": there is no note there. */
export const NONE = 'None';

/** A place on the circle, 0 = C at the top, clockwise; any whole number folds onto it. */
const fold = (i: number) => ((i % NOTES) + NOTES) % NOTES;
/** A place's name the way its line is walked: sharps going up, flats coming down. */
const nameAt = (i: number, dir: 1 | -1) => (dir === 1 ? SHARPS : FLATS)[fold(i)] as string;
/** Both names of a place, or the one it has. */
export const namesAt = (i: number): string[] => [...new Set([nameAt(i, 1), nameAt(i, -1)])];
/** Where a written note sits, or -1: E♯, B♯, C♭ and F♭ are the mistake the two gaps are asked for, not other names here. */
export const placeOf = (note: string) => Math.max((SHARPS as readonly string[]).indexOf(note), (FLATS as readonly string[]).indexOf(note));

export type Question = {
  id: string;
  /** What is asked, over the note it is asked of: "After" F, "Tone below" B♭. */
  lead: string;
  note: string;
  /** The place the question starts from: the only one the circle names while it is open. */
  from: number;
  /** The place the drawn step ends on, and which way round it goes. */
  to: number;
  dir: 1 | -1;
  answer: string;
  /** Right after this long, two taps for a black key included, is right but not yet known by heart. */
  slowMs: number;
};

type Kind = 'gap' | 'next' | 'previous' | 'same' | 'semitone' | 'tone';

const places = Array.from({ length: NOTES }, (_, i) => i);
const natural = (i: number) => nameAt(i, 1).length === 1;
const both = (kind: Kind, of: readonly number[]) => of.flatMap((i) => [`${kind}:up:${i}`, `${kind}:down:${i}`]);
/**
 * Every question, in the order they are met: the two places with no note between, then every step upwards, the way
 * down and the second names, then semitones and tones, which are those same steps under their own names.
 */
export const STAGES: readonly (readonly string[])[] = [
  places.filter((i) => natural(i) && natural(i + 1)).map((i) => `gap:up:${i}`),
  [...places.filter((i) => natural(i) && !natural(i + 1)).map((i) => `gap:up:${i}`), ...places.map((i) => `next:up:${i}`)],
  [...places.map((i) => `previous:down:${i}`), ...both('same', places.filter((i) => !natural(i)))],
  [...both('semitone', places), ...both('tone', places)],
];

/** The question an id stands for. */
export function question(id: string): Question {
  const [kind, way, at] = id.split(':') as [Kind, 'up' | 'down', string];
  const dir: 1 | -1 = way === 'up' ? 1 : -1;
  const from = Number(at);
  const note = nameAt(from, dir);
  const side = dir === 1 ? 'above' : 'below';
  const base = { id, note, from, dir } as const;
  switch (kind) {
    case 'gap': {
      const between = fold(from + 1);
      const to = natural(between) ? between : fold(from + 2);
      return { ...base, lead: 'Between', note: `${note} and ${nameAt(to, 1)}`, to, answer: natural(between) ? NONE : nameAt(between, 1), slowMs: 5000 };
    }
    // The other name of the place it stands on, so there is no step to draw.
    case 'same':
      return { ...base, lead: 'Same as', to: from, answer: nameAt(from, dir === 1 ? -1 : 1), slowMs: 6000 };
    case 'next':
    case 'previous':
      return { ...base, lead: dir === 1 ? 'After' : 'Before', to: fold(from + dir), answer: nameAt(from + dir, dir), slowMs: 5000 };
    case 'semitone':
    case 'tone': {
      const to = from + dir * (kind === 'tone' ? 2 : 1);
      return { ...base, lead: `${kind === 'tone' ? 'Tone' : 'Semitone'} ${side}`, to: fold(to), answer: nameAt(to, dir), slowMs: 6000 };
    }
  }
}

/** Whether a named note answers it. C♯ and D♭ are one note, so either name does, except when the other name is what's asked. */
export function isRight(q: Question, said: string): boolean {
  if (said === q.answer) return true;
  const at = placeOf(said);
  return at >= 0 && q.to !== q.from && at === placeOf(q.answer);
}

/** The question in words, for the list of misses and a screen reader. */
export const askOf = (q: Question) => `${q.lead} ${q.note}`;
/** A note as a screen reader should say it. */
export const spoken = (note: string) => note.replaceAll('♯', ' sharp').replaceAll('♭', ' flat');
