import { library } from '../store/library';
import { entryScreen } from './entry';
import { readForToday } from './firstVisit';
import { loadInstall } from './installEntry';
import { isStandalone, readInstallState } from './installState';
import { matchRoute } from './router';
import { loadFirst } from './screens';

/** Today's storage, then install code only when that step is what opens: a routine or setup never waits on it. */
async function today() {
  await readForToday();
  const entry = entryScreen(true, library.get(), readInstallState(), isStandalone());
  if (entry === 'install' || entry === 'welcome') await loadInstall();
}

/**
 * Resolves once the first screen can be drawn whole. The launch screen covers the page until then anyway, and drawing
 * the app under it first made a slow phone draw it twice. Never rejects: when the screen's code fails, the app is
 * drawn at once, and useScreen asks again and shows the failure.
 */
export async function readyToDraw(): Promise<void> {
  const id = matchRoute(location.pathname)?.id;
  const ready = Promise.all([loadFirst(), id === 'today' && today()]).catch((err: unknown) =>
    console.error('Could not load the first screen', err),
  );
  // The not-found page has no code of its own to wait for.
  if (id) await ready;
}
