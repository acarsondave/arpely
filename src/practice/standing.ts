/** How settled a strum pattern is, as the result's three strokes: 0 new, 1-2 learning, 3 automatic. */
export type Standing = 0 | 1 | 2 | 3;

/** A day in time at least this often moves a learning pattern up a stroke. */
const SETTLED_PERCENT = 85;

/** One counted day: the first ever takes a pattern from new to learning; a day at or past the bar moves it up one. */
export function grow(from: Standing, percent: number): Standing {
  if (from === 0) return 1;
  return percent >= SETTLED_PERCENT ? (Math.min(3, from + 1) as Standing) : from;
}

/** A pattern's standing from its counted days, oldest first. */
export function standingOf(percents: readonly number[]): Standing {
  return percents.reduce<Standing>(grow, 0);
}

/** The meter's word for each standing, also its label for screen readers. */
export const STANDING_WORD = ['New', 'Learning', 'Learning', 'Automatic'] as const;

/**
 * The standing a result shows. `before` comes from the days before today; today counts once, at its best
 * counted take so far (`todayBest`, from earlier takes or sessions) or this one (`take`, undefined when not
 * counted). `grew` is true only when this take is what moved it.
 */
export function standingAfter(before: Standing, take: number | undefined, todayBest: number | undefined): { after: Standing; grew: boolean } {
  const was = todayBest === undefined ? before : grow(before, todayBest);
  const day = take === undefined ? todayBest : Math.max(take, todayBest ?? take);
  const after = day === undefined ? before : grow(before, day);
  return { after, grew: after > was };
}
