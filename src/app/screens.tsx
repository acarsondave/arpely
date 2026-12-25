import { useEffect, useLayoutEffect, useReducer } from 'react';
import { holdInert } from '../ui/inert';
import { holdBoot } from './boot';
import { PAGES, type PageOf } from './pages';
import { matchRoute, type RouteId } from './router';

/*
 * Screens load on demand: the one a visit opens on first, then the rest in the background, so moving between
 * them is instant. A loaded screen renders directly, not through lazy(), which suspends for a tick even when the
 * chunk is already here and would blank the app on every tab change.
 */

const loaded = new Map<RouteId, PageOf>();
const loading = new Map<RouteId, Promise<void>>();

/**
 * Safari answers import() with a chunk's old failure, even after a reload, until something else fetches the file. The
 * build adds a preload link for every chunk a screen needs; the ones that did load come back from the browser's cache.
 */
const fetchAgain = () =>
  Promise.allSettled([...document.querySelectorAll<HTMLLinkElement>('link[rel=modulepreload]')].map((link) => fetch(link.href)));

/**
 * Fetches a screen's code, trying twice. A failure isn't kept here, so the next visit to the screen asks again, but
 * Chromium keeps a failed import() until a reload, which the crash screen offers.
 */
export function loadScreen(id: RouteId): Promise<void> {
  let wait = loading.get(id);
  if (!wait) {
    wait = PAGES[id]().catch(() => fetchAgain().then(PAGES[id])).then(
      (page) => void loaded.set(id, page),
      (err: unknown) => {
        loading.delete(id);
        throw err;
      },
    );
    loading.set(id, wait);
  }
  return wait;
}

/** Everything else, one at a time so a tap in between isn't held up. Stops at a failure: a visit to the screen retries it. */
export async function loadRest() {
  try {
    for (const id of Object.keys(PAGES) as RouteId[]) {
      await loadScreen(id);
      await new Promise((next) => setTimeout(next, 50));
    }
  } catch (err) {
    console.warn('Could not fetch the other screens ahead of time', err);
  }
}

const REST_AFTER_MS = 2000;

/** The screen this visit opens on. The others start a little later, to give its pictures a head start. */
export async function loadFirst() {
  await loadScreen(matchRoute(location.pathname)?.id ?? 'today');
  setTimeout(() => void loadRest(), REST_AFTER_MS);
}

/** The screen's page, or a wait while its code loads. A failed load throws, so the crash screen offers the reload. */
export function useScreen(id: RouteId | undefined): PageOf {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [failed, fail] = useReducer((_: { id: RouteId; err: unknown } | null, next: { id: RouteId; err: unknown }) => next, null);
  const page = id ? loaded.get(id) : undefined;
  useEffect(() => {
    if (!id || page) return;
    let live = true;
    loadScreen(id).then(
      () => live && redraw(),
      (err: unknown) => live && fail({ id, err }),
    );
    return () => {
      live = false;
    };
  }, [id, page]);
  if (failed && failed.id === id && !page) throw failed.err;
  return page ?? LOADING;
}

/** Holds the launch screen up while the first screen loads. On a later tap the shell stays and only the page is empty. */
function ScreenWait() {
  // Under the launch screen the shell can't be seen yet, so it can't be used either. Released before boot.ts takes over.
  useLayoutEffect(() => (document.querySelector('#boot:not(.is-out)') ? holdInert(document.getElementById('root')) : undefined), []);
  useLayoutEffect(holdBoot, []);
  return <div aria-busy className="h-full" />;
}

const LOADING: PageOf = () => ({ full: true, body: <ScreenWait /> });
