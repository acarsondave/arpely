import { useSyncExternalStore } from 'react';
import { APP_PATHS, normalizePath } from './paths';
import { subscribe } from './router';
import { fillOffline, offlineUnavailable } from './offline';

/**
 * Service worker registration and updates. A new version installs in the background and waits. On
 * Today, with nothing open, it is applied at a quiet moment (the app going to the background, coming
 * back before the user touches anything, or arriving on Today); anywhere else the app offers a reload
 * instead of swapping code under a session, a recording or a half-filled form.
 */

/** A resumed tab or home-screen app never navigates, so it asks for a new version itself, at most this often. */
const CHECK_EVERY_MS = 30 * 60_000;
/** While the app stays open and visible. */
const POLL_MS = 60 * 60_000;
/** After a navigation: lets the new page render and the page left behind finish saving before judging it quiet. */
const NAV_SETTLE_MS = 1500;

let waiting: ServiceWorker | null = null;
let updateAccepted = false;
/** The pending skip-waiting was started by the app, not the user, so the reload must still find the page quiet. */
let autoApplied = false;
/** A newer version took over from another tab; this page still runs the old code. */
let superseded = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function wait(w: ServiceWorker) {
  waiting = w;
  // Replaced by a newer install before it activated: drop it, or an accepted update would hang on it.
  w.addEventListener('statechange', () => {
    if (w.state !== 'redundant' || waiting !== w) return;
    waiting = null;
    updateAccepted = autoApplied = false;
    notify();
  });
  notify();
}

function track(reg: ServiceWorkerRegistration) {
  // An update only where this registration already runs a version. The page's controller can't tell: on the
  // first launch after the move to / it is the old /app worker, and the root install is not an update.
  if (reg.waiting && reg.active) wait(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const next = reg.installing;
    next?.addEventListener('statechange', () => {
      if (next.state === 'installed' && reg.active) wait(next);
    });
  });
}

/**
 * Removes the registration from when the app lived under /app. Left alone, it would keep the pages it
 * opened (an install whose start URL is /app) on a worker whose updates the app never hears about.
 */
export async function dropLegacyScope(sw: Pick<ServiceWorkerContainer, 'getRegistrations'> = navigator.serviceWorker) {
  for (const reg of await sw.getRegistrations()) if (new URL(reg.scope).pathname === '/app') await reg.unregister();
}

/** Registers the worker in production builds. Failure leaves the app working online only, so it is reported, not thrown. */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('arpely.update') : null;
  if (tabs) answerQuiet(tabs, onQuietPage);
  /** This registration runs the page. Not the old /app one: its handover to / is a first install, not an update. */
  let controlled = false;
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(
    (reg) => {
      controlled = !!reg.active && navigator.serviceWorker.controller === reg.active;
      track(reg);
      watchForUpdates(reg);
      dropLegacyScope().catch((err: unknown) => console.error('The old /app service worker could not be removed.', err));
      fillOffline().catch((err: unknown) => console.error('Offline: the background save stopped.', err));
    },
    (err: unknown) => {
      offlineUnavailable();
      console.error('Offline support is unavailable: the service worker failed to register.', err);
    },
  );
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateAccepted) {
      updateAccepted = false;
      // Activation is async; if the user started something meanwhile, offer the reload instead.
      if (autoApplied && !onQuietPage()) {
        autoApplied = false;
        superseded = true;
        notify();
        return;
      }
      location.reload();
      return;
    }
    // The first install also changes the controller (clients.claim): nothing to reload into, and
    // reloading would restart a session the user just began.
    if (!controlled) {
      controlled = true;
      return;
    }
    // Another tab accepted an update. Don't reload under the user; offer it, as for a waiting worker.
    superseded = true;
    notify();
  });
}

const OPEN_LAYER = 'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]';

/** Today with no query, nothing open and no field focused: no practice, recording, tuner or form is live. */
function onQuietPage() {
  const focused = document.activeElement;
  return (
    normalizePath(location.pathname) === APP_PATHS.today &&
    !location.search &&
    !document.querySelector(OPEN_LAYER) &&
    !(focused instanceof HTMLElement && (focused.matches('input, textarea, select') || focused.isContentEditable))
  );
}

/** How long other tabs get to say they are busy before an automatic update goes ahead. */
export const ASK_MS = 300;

/**
 * Asks the app's other tabs whether they are quiet; a busy answer within `ms` says no. Activating a version
 * moves every tab onto its worker, so one quiet Today must not decide for a session running in another tab.
 * A frozen background tab can't answer and counts as quiet; it picks up `superseded` and the pill on resume.
 */
export function othersQuiet(channel: BroadcastChannel | null, ms = ASK_MS): Promise<boolean> {
  if (!channel) return Promise.resolve(true);
  return new Promise((done) => {
    const hear = (e: MessageEvent) => e.data === 'busy' && finish(false);
    const timer = setTimeout(() => finish(true), ms);
    const finish = (quiet: boolean) => {
      clearTimeout(timer);
      channel.removeEventListener('message', hear);
      done(quiet);
    };
    channel.addEventListener('message', hear);
    channel.postMessage('quiet?');
  });
}

/** This tab's answer when another one asks. */
export function answerQuiet(channel: BroadcastChannel, quiet: () => boolean) {
  channel.addEventListener('message', (e) => e.data === 'quiet?' && channel.postMessage(quiet() ? 'quiet' : 'busy'));
}

// Opened with the worker, so dev builds and tests that import this module hold no channel.
let tabs: BroadcastChannel | null = null;
let asking = false;

function applyIfQuiet() {
  if (!(superseded || waiting) || updateAccepted || asking || !onQuietPage()) return;
  // Reloading into a version another tab already activated touches only this tab.
  if (superseded) {
    autoApplied = true;
    apply();
    return;
  }
  asking = true;
  void othersQuiet(tabs).then((quiet) => {
    asking = false;
    // The user may have started something here during the wait too.
    if (!quiet || updateAccepted || !waiting || !onQuietPage()) return;
    autoApplied = true;
    apply();
  });
}

/** Asks for a new version on resume (throttled) and hourly while visible; applies a ready one when quiet. */
function watchForUpdates(reg: ServiceWorkerRegistration) {
  let lastCheck = Date.now();
  // True from a launch or resume until the first touch or key: a version found then swaps in before
  // the user has started anything. One found later (an hourly poll) waits for the next quiet moment.
  let untouched = true;
  let inputs = 0;
  let navTimer: ReturnType<typeof setTimeout> | undefined;
  const touched = () => {
    untouched = false;
    inputs++;
  };
  addEventListener('pointerdown', touched, { capture: true, passive: true });
  addEventListener('keydown', touched, { capture: true });
  const check = () => {
    lastCheck = Date.now();
    // A failed check (offline, server down) changes nothing; the next resume or poll tries again.
    reg.update().catch(() => undefined);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') untouched = true;
    applyIfQuiet();
    if (document.visibilityState === 'visible' && Date.now() - lastCheck >= CHECK_EVERY_MS) check();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') check();
  }, POLL_MS);
  subscribe(() => {
    clearTimeout(navTimer);
    const before = inputs;
    // A tap during the settle time means the user is already doing something on the new page.
    navTimer = setTimeout(() => inputs === before && applyIfQuiet(), NAV_SETTLE_MS);
  });
  listeners.add(() => {
    if (document.visibilityState === 'hidden' || untouched) applyIfQuiet();
  });
  applyIfQuiet();
}

function apply() {
  if (superseded || !waiting) {
    location.reload();
    return;
  }
  updateAccepted = true;
  waiting.postMessage({ type: 'skip-waiting' });
}

/** The user's reload from the Update pill: activates the waiting version, or reloads if it is already active. */
export function applyUpdate() {
  autoApplied = false;
  apply();
}

export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => superseded || waiting !== null,
  );
}
