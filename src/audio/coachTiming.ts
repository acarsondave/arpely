/* The coach's timing (coach.ts): how lines are spaced, how late one may start, and what is remembered between them. */

/** Silence between two lines said back to back, and after the last, so the count never lands on a word. */
export const BETWEEN_MS = 300;
/** The first line starts this long after say(): time to fetch and decode. Lines not ready soon after are dropped. */
export const LEAD_MS = 400;
/** How late the lines may still start: it comes out of the pause after the last, never out of what follows. */
export const GRACE_MS = 250;
/** The most a line may be late where there is room for it: later than this, it no longer belongs to what it's about. */
export const LATE_MS = 3000;
/** The most a line may be late where what follows waits for it (an intro's count): longer is dead air. */
export const WAIT_MS = 1500;
/** Takes of a situation not to repeat: the last few heard. */
export const RECENT = 3;
/** A line cut short (the rest skipped, the voice turned off) fades this fast instead of clicking. */
export const FADE_SEC = 0.06;
/** Decoded clips kept (float PCM, ~0.7 MB each): enough for the rest's line and a repeated drill's intro. */
export const KEEP = 8;
