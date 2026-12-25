import { needsOnboarding } from '../onboard/trigger';
import type { Onboarding } from '../store/model';

/** What covers the app on this frame. `boot`: storage hasn't answered yet, so nothing is shown rather than the wrong screen. */
export type EntryScreen = 'boot' | 'welcome' | 'install' | 'setup' | null;

type Library = { status: string; routines: readonly unknown[]; onboarding: Onboarding | null };

/**
 * Decided on every render, first paint included: until the library has loaded, Today can't know whether
 * setup, the install step or the routine comes first, and showing Today then swapping it reads as a flash.
 * Only Today opens these, so a deep link to Settings or Songs still lands where it points.
 */
export function entryScreen(today: boolean, library: Library, install: { skipped?: number; welcomed?: boolean }, standalone: boolean): EntryScreen {
  if (!today) return null;
  if (library.status === 'loading') return 'boot';
  // I2: the installed app's first open on Today, with whatever setup answers the tab's cookie carried.
  if (library.status === 'ready' && standalone && !install.welcomed) return 'welcome';
  if (!needsOnboarding(library)) return null;
  // I1: once per browser profile, before setup's first question, never in the installed app.
  const untouched = (library.onboarding?.step ?? 1) === 1 && !library.onboarding?.chords.length;
  if (!standalone && !install.skipped && untouched) return 'install';
  return 'setup';
}
