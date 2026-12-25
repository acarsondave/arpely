/** Each module's page on justinguitar.com, by module number. The slugs follow no pattern, so they're listed (checked 22 Dec 2026). */
const SLUGS: Record<number, string> = {
  1: 'a-d-chords-play-your-first-song',
  2: 'module-2-the-e-gunn',
  3: 'beginner-guitar-lesson-3',
  4: 'metronome-stretches-the-pattern',
  5: 'beginner-guitar-lesson-5',
  6: '6-8-time-fast-changes-alternate-picking',
  7: 'lesson-7-consolidation-and-polishing',
};

export const lessonUrl = (n: number) => `https://www.justinguitar.com/modules/${SLUGS[n]}`;
