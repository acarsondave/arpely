import type { UserRiff } from '../store/db';

/** A riff keeps the newer edit's notes, and the practice from both sides: playing it on one device never undoes an edit made on another. */
export function mergeRiff(mine: UserRiff, theirs: UserRiff): UserRiff {
  // A tie settles on the same side whichever device asks, or two devices would hand their copies back and forth.
  const later = (k: 'updatedAt' | 'playedAt') => ((theirs[k] ?? 0) - (mine[k] ?? 0) || (JSON.stringify(theirs) > JSON.stringify(mine) ? 1 : -1)) > 0;
  const edit = later('updatedAt') ? theirs : mine;
  const played = later('playedAt') ? theirs : mine;
  const { clean, playedAt } = played;
  const bestClean = mine.bestClean === undefined ? theirs.bestClean : Math.max(mine.bestClean, theirs.bestClean ?? 0);
  const merged: UserRiff = { ...edit, speed: Math.max(mine.speed, theirs.speed), ...(clean === undefined ? {} : { clean }), ...(bestClean === undefined ? {} : { bestClean }), ...(playedAt === undefined ? {} : { playedAt }) };
  return JSON.stringify(merged) === JSON.stringify(mine) ? mine : merged;
}
