import { useSyncExternalStore } from 'react';
import type { Onboarding } from '../store/model';

/*
 * Installing Arpely as an app. One screen before setup asks for it,
 * because on iOS/iPadOS and macOS Safari the installed app gets its own storage: only cookies are copied at Add, so
 * setup answers given in a tab ride over in a small cookie. Everything here is best-effort browser detection;
 * when it is unsure the screen shows generic steps, and "Continue in browser" is always there.
 */

/** What the install screen shows. Phone and desktop layouts each draw the ones that make sense at their width. */
export type Platform =
  | 'ios-safari'
  | 'ios-chrome'
  | 'inapp-ios'
  | 'android'
  | 'android-menu'
  | 'android-firefox'
  | 'inapp-android'
  | 'chrome'
  | 'edge'
  | 'mac-safari'
  | 'firefox-win'
  | 'firefox-mac'
  | 'installed';

const IN_APP = /Instagram|FBAN|FBAV|musical_ly|TikTok|LinkedInApp|\bGSA\/|\bLine\/|Snapchat|Pinterest|MicroMessenger|Barcelona/;

/**
 * The platform for a user agent. `prompt` = the browser offered a one-tap install (beforeinstallprompt or
 * navigator.install). iPadOS reports a Mac UA, told apart by its touch points; Safari 26 freezes the UA
 * version, so no version is read.
 */
export function platformOf(ua: string, { touchPoints = 0, prompt = false, installed = false } = {}): Platform {
  if (installed) return 'installed';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  if (ios) {
    if (IN_APP.test(ua)) return 'inapp-ios';
    return /CriOS|EdgiOS|FxiOS/.test(ua) ? 'ios-chrome' : 'ios-safari';
  }
  if (/Android/.test(ua)) {
    if (IN_APP.test(ua) || /; wv\)/.test(ua)) return 'inapp-android';
    if (/Firefox/.test(ua)) return 'android-firefox';
    return prompt ? 'android' : 'android-menu';
  }
  if (/Firefox/.test(ua)) return /Windows/.test(ua) ? 'firefox-win' : 'firefox-mac';
  if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return 'mac-safari';
  // Chromium desktop, and anything unrecognised: Chrome's steps are the generic browser ones.
  return /Edg\//.test(ua) && !prompt ? 'edge' : 'chrome';
}

const APP_MODES = ['standalone', 'minimal-ui', 'window-controls-overlay'].map((m) => `(display-mode: ${m})`);
/** Running as the installed app (Home Screen, Dock, own window). Not fullscreen: an F11 tab matches that too. */
export function isStandalone(): boolean {
  return (
    APP_MODES.some((q) => matchMedia(q).matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/* ------------------------------------------------------------------ one-time state */

/** localStorage `arpely.install`. `sessions` counts sessions finished in a tab, for the one reminder.
    `routines`: this browser holds a routine, so Today opens on it rather than on the install step. */
export type InstallState = { v: 1; skipped?: number; reminded?: boolean; welcomed?: boolean; sessions?: number; routines?: boolean };
type InstallPatch = Partial<Omit<InstallState, 'v'>>;
const KEY = 'arpely.install';

/** Cached so a blocked localStorage still holds the answer for this page's life. */
let state: InstallState | null = null;
/** Answers storage refused, saved with the next write that works. */
let held: InstallPatch = {};

function readStored(): InstallState {
  const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  return raw && typeof raw === 'object' && (raw as { v?: unknown }).v === 1 ? (raw as InstallState) : { v: 1 };
}

export function readInstallState(): InstallState {
  if (state) return state;
  try {
    state = readStored();
  } catch {
    // Unreadable or blocked storage: the screen shows once more next time, which is the only cost.
    state = { v: 1 };
  }
  return state;
}

/** What another tab may have saved since this one last looked; the cache when storage can't say. */
function latest(): InstallState {
  try {
    return { ...readStored(), ...held };
  } catch {
    return readInstallState();
  }
}

/** Merges into what's stored now, not this tab's cache: a stale copy would undo another tab's answers. */
export function writeInstallState(patch: InstallPatch | ((now: InstallState) => InstallPatch)) {
  const now = latest();
  const change = typeof patch === 'function' ? patch(now) : patch;
  state = { ...now, ...change, v: 1 };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    held = {};
  } catch (err) {
    held = { ...held, ...change };
    console.warn('Install choice not saved: this browser blocks storage.', err);
  }
  notify();
}

/** Today's one reminder (I3) is due: two sessions finished in a tab, not yet shown. Cheap checks first. */
export function nudgeDue(s: InstallState): boolean {
  return !s.reminded && (s.sessions ?? 0) >= 2 && typeof matchMedia !== 'undefined' && !isStandalone();
}

/** A session ended on its summary in a browser tab (the reminder waits for the 2nd). */
export function countFinishedSession() {
  if (isStandalone()) return;
  writeInstallState((now) => ({ sessions: (now.sessions ?? 0) + 1 }));
}

/* ------------------------------------------------------------------ the browser's install offer */

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type InstallNavigator = Navigator & {
  install?: () => Promise<unknown>;
  getInstalledRelatedApps?: () => Promise<unknown[]>;
};

let deferred: PromptEvent | null = null;
let installedHere = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
let snapshot = { prompt: false, installed: false, state: readInstallState() };
function refresh() {
  const prompt = !!deferred || 'install' in navigator;
  snapshot = { prompt, installed: installedHere, state: readInstallState() };
}
listeners.add(refresh);

/**
 * Call once at startup: beforeinstallprompt fires early, often before any screen wants it.
 * Related-apps lookup finds an install made in another tab (Android Chrome, desktop Chromium).
 */
export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installedHere = true;
    deferred = null;
    notify();
  });
  const nav = navigator as InstallNavigator;
  nav.getInstalledRelatedApps?.().then(
    (apps) => {
      if (apps.length === 0) return;
      installedHere = true;
      notify();
    },
    // Not supported in this context: nothing is known, which is the default.
    () => undefined,
  );
  refresh();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useInstall = () => useSyncExternalStore(subscribe, () => snapshot);
/** Whether this page is in the app's own window, followed live: desktop Chrome moves the open tab into it on install. */
export const useStandalone = () => useSyncExternalStore(followWindow, isStandalone);
function followWindow(l: () => void) {
  const modes = APP_MODES.map((q) => matchMedia(q));
  modes.forEach((q) => q.addEventListener('change', l));
  return () => modes.forEach((q) => q.removeEventListener('change', l));
}
/** Only the saved answers: the browser's install offer arrives during launch, and must not redraw the whole app. */
export const useInstallAnswers = () => useSyncExternalStore(subscribe, () => snapshot.state);

/**
 * The one-tap install. `navigator.install` (Chrome 158+) when present, else the deferred prompt.
 * Resolves 'dismissed' when the user cancels, which leaves the screen as it was.
 */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const nav = navigator as InstallNavigator;
  if (nav.install) {
    try {
      await nav.install();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'dismissed';
      throw err;
    }
    installedHere = true;
    notify();
    return 'accepted';
  }
  const event = deferred;
  if (!event) return 'unavailable';
  await event.prompt();
  const { outcome } = await event.userChoice;
  // A prompt can be shown once; the browser fires a fresh event if it is offered again.
  deferred = null;
  if (outcome === 'accepted') installedHere = true;
  notify();
  return outcome;
}

/* ------------------------------------------------------------------ setup answers, carried by cookie */

const COOKIE = 'arpely_handoff';
const WEEK = 7 * 24 * 60 * 60;
type Handoff = { v: 1; chords: string[]; heard: string[]; module: number | null; mic: boolean };

/** Mirrors setup's answers into a first-party cookie (Safari copies cookies, and only cookies, into the installed app). */
export function writeHandoff(o: Onboarding) {
  const payload: Handoff = { v: 1, chords: o.chords, heard: o.heard, module: o.module, mic: o.mic };
  // UTF-8 first: btoa throws on anything past Latin-1 (a ♯ in a chord name would take the app down).
  const value = toBase64(JSON.stringify(payload));
  // Under 1 KB with room to spare: chord names are short and there are at most a few dozen.
  if (value.length > 900) {
    console.warn('Setup answers too large to carry into the installed app; not carried.');
    clearHandoff();
    return;
  }
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  try {
    document.cookie = `${COOKIE}=${value}; Max-Age=${WEEK}; Path=/; SameSite=Lax${secure}`;
  } catch (err) {
    // Cookies off: the tab keeps working, the installed app just starts setup fresh.
    console.warn('Could not save setup answers for the installed app', err);
  }
}

function clearHandoff() {
  try {
    document.cookie = `${COOKIE}=; Max-Age=0; Path=/`;
  } catch {
    // Nothing to clear when cookies are off.
  }
}

const toBase64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const fromBase64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

/** Reads and deletes the cookie, once per page: later calls get the same answer (React may run an initializer twice). */
let taken: Omit<Handoff, 'v'> | null | undefined;
export function takeHandoff(): Omit<Handoff, 'v'> | null {
  if (taken === undefined) taken = readHandoff();
  return taken;
}

/** Null when there is none or it doesn't parse (an old version, a hand edit). */
function readHandoff(): Omit<Handoff, 'v'> | null {
  const raw = document.cookie.split('; ').find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!raw) return null;
  clearHandoff();
  try {
    const h = JSON.parse(fromBase64(raw)) as Partial<Handoff>;
    const names = (x: unknown) => Array.isArray(x) && x.every((c) => typeof c === 'string' && c.length <= 8);
    if (h.v !== 1 || !names(h.chords) || !names(h.heard) || !(h.module === null || Number.isInteger(h.module)) || typeof h.mic !== 'boolean') return null;
    return { chords: h.chords as string[], heard: h.heard as string[], module: h.module ?? null, mic: h.mic };
  } catch {
    return null;
  }
}
