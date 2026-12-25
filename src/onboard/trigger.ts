import type { Onboarding } from '../store/model';
import { chordsBy, moduleForChords, moduleOf, taught } from '../plan/curriculum';

/** First run: no routine yet and setup neither finished nor closed. */
export function needsOnboarding(s: { status: string; routines: readonly unknown[]; onboarding: Onboarding | null }) {
  return s.status === 'ready' && s.routines.length === 0 && (s.onboarding?.status ?? 'open') === 'open';
}

/**
 * The known chords after the chord check places you at a module: the modules before it, and what you played or
 * tapped up to it (untaught chords too). A module you picked wins, so chords heard past it don't place you higher.
 * Placement reads the latest module you hold a chord of, so a pick with none of its chords held claims them.
 */
export function placedChords(held: readonly string[], check: Pick<Onboarding, 'chords' | 'heard' | 'module'>) {
  const played = [...check.chords, ...check.heard];
  const at = check.module ?? moduleForChords(played);
  const known = [...held, ...chordsBy(at - 1), ...played.filter((c) => !taught(c) || moduleForChords([c]) <= at)];
  const own = moduleOf(at).chords;
  return [...new Set(own.some((c) => known.includes(c)) ? known : [...known, ...own])];
}
