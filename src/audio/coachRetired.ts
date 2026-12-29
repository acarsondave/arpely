import type { Manifest } from './coachFiles';

/** Voices recorded when ear training was a quiz that only asked for names. A new recording gets a new folder, so it passes. */
const OLD_EAR = new Set(['v2.8ff97213', 'v8.f2397387', 'v10.796cd0a9', 'v12.c9dd8d5e', 'v13.f8b5f440']);
/** The takes of its intro that are still true. */
const STILL_TRUE = [1, 2];

/** A voice's lines without the takes that describe a drill as it no longer is. */
export function current(dir: string, { lines }: Manifest): Manifest {
  if (!lines.intro_ear || !OLD_EAR.has(dir)) return { lines };
  return { lines: { ...lines, intro_ear: lines.intro_ear.filter(([take]) => STILL_TRUE.includes(take)) } };
}
