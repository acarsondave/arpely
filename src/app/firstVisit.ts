import { useEffect } from 'react';
import { library } from '../store/library';
import { isStandalone, nudgeDue, readInstallState, writeInstallState } from './installState';
import { appRouteOf } from './paths';

/* Setup runs once per install, so its listeners and the strum engine load only when it's due. */
export const loadOnboarding = () => import('../onboard/Onboarding');
const SETUP_AFTER_MS = 1000;

let readAlready = false;

/** Today's read, asked for before React starts. Other screens ask for their own. */
export async function readForToday() {
  if (appRouteOf(location.pathname) !== 'today') return;
  readAlready = true;
  await library.load();
}

/** What Today needs before it's drawn: the library, and setup's code when setup is due. `routines`: whether storage holds
    any, null until it has answered. */
export function useFirstVisit(today: boolean, onboarding: boolean, routines: boolean | null) {
  // Read here, not by Today: Today isn't drawn until storage has answered, so it can't be the one to ask.
  useEffect(() => {
    if (!today) return;
    // The launch's own read has just landed; reading again would draw everything twice.
    if (readAlready) readAlready = false;
    else void library.load();
  }, [today]);

  // Routines that came by sync or import never pass the install step, so its Continue can't be what says so.
  useEffect(() => {
    if (routines !== null && routines !== !!readInstallState().routines) writeInstallState({ routines });
  }, [routines]);

  // Fetched while the install step is up, so Continue lands on setup, not on a blank wait while the chunk loads. A
  // moment after storage answers: fetched at once, setup's code and pictures held up the install step's own.
  useEffect(() => {
    if (!onboarding) return;
    const wait = setTimeout(() => {
      loadOnboarding().catch((err: unknown) => console.error('Onboarding chunk failed to prefetch', err));
    }, SETUP_AFTER_MS);
    return () => clearTimeout(wait);
  }, [onboarding]);
}

/** Whether Today will likely open on install UI: the reminder is due, or this browser has never been past the
    install step and holds no routine, so it's probably the first screen and shouldn't wait for storage to say so. */
export function installWanted(): boolean {
  if (typeof location === 'undefined') return false;
  const state = readInstallState();
  return nudgeDue(state) || (!state.skipped && !state.routines && appRouteOf(location.pathname) === 'today' && !isStandalone());
}
