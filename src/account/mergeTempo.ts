import { KEEP } from '../practice/tempo';
import type { TempoPrefs } from '../store/tempoPrefs';

/** Each drill's runs from both sides, oldest first, trimmed as addRun does. Keys are sorted, so two devices settle on one text. */
export function mergeTempo(mine: TempoPrefs['tempo'], theirs: TempoPrefs['tempo']): TempoPrefs['tempo'] {
  const drills = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].sort();
  const merged = Object.fromEntries(
    drills.map((k) => [k, [...new Map([...(theirs[k] ?? []), ...(mine[k] ?? [])].map((r) => [r.at, r])).values()].sort((a, b) => a.at - b.at).slice(-KEEP)]),
  );
  return JSON.stringify(merged) === JSON.stringify(mine) ? mine : merged;
}
