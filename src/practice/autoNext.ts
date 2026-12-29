/** Seconds a coached session stays on a drill's result before it moves on by itself. */
export const AUTO_NEXT = 8;

/** A second off a countdown, unless it would then run out on the coach, who has `said` ms still to say. */
export const tick = (left: number, said: number) => (said > (left - 1) * 1000 ? left : left - 1);
