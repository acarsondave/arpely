/**
 * A strike in a clean drill has to rise this far over the level just before it (the engine's `rise`), or it is a
 * swell in the chord still ringing. The figures behind it are in ear-engine's DECISIONS.md.
 */
export const MIN_RISE = 1.1;
/** Counts in a clean drill closer than this are one placement: no hand lifts clear and rebuilds a shape faster (daily-fret, 309 recorded placements). */
export const MIN_PLACEMENT_SEC = 0.6;
