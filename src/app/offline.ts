import { useSyncExternalStore } from 'react';
import { audioInput } from '../audio/browser';
import type { GuitarKind } from '../store/db';
import { guitarKind } from './guitar';
import { isStandalone } from './installState';
import { connection, held } from './network';
import { subscribe as onNavigate } from './router';

/**
 * The background fill. The service worker's install takes only what boots the app; the rest (the
 * guitar's notes, the art) is saved here a few files at a time, only while the player is idle: never during a
 * navigation, a touch or a live mic. Data Saver, 2G and offline wait (the worker still keeps whatever the
 * player opens). Once everything is saved, it asks the browser to keep its storage.
 */

type Saved = { saved: number; total: number };
export type OfflineState =
  /** No service worker: dev builds, private modes that refuse it, old browsers. */
  | { status: 'off' }
  | ({ status: 'saving' } & Saved)
  /** `failed`: a file kept failing, so the fill stopped until the next launch. */
  | ({ status: 'paused'; why: 'data' | 'offline' | 'failed' } & Saved)
  /** Storage refused the next file. What's saved still works. */
  | ({ status: 'full' } & Saved)
  | ({ status: 'ready' } & Saved);

/** The worker's answer to a fill request (src/sw/sw.ts). */
type Report = Saved & { left: number; failed: number; error?: 'full' };

/** Files per batch: a batch is a few hundred KB at most, done long before the player's next move. */
const BATCH = 3;
/** Quiet time after a touch, key or navigation before the next batch. */
const SETTLE_MS = 3000;
/** A worker that doesn't answer in this long (replaced, killed) counts as a failed batch. */
const ANSWER_MS = 30_000;
/** After a failed batch, or while waiting on the network. */
const RETRY_MS = 60_000;
/** Failed rounds in a row, with nothing saved, before the fill gives up until the next launch. */
const GIVE_UP = 3;
/** Where the guitar format this browser plays is kept, so an offline launch knows it without a download. */
const FORMAT_KEY = 'arpely.guitarFormat';
const FORMATS = ['webm', 'mp3'] as const;
type Format = (typeof FORMATS)[number];

// Saving from the first frame in a production build, so the welcome screen's line doesn't flash in late.
let state: OfflineState = import.meta.env.PROD && typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? { status: 'saving', saved: 0, total: 0 } : { status: 'off' };
const listeners = new Set<() => void>();
function set(next: OfflineState) {
  state = next;
  listeners.forEach((l) => l());
}

export function useOffline(): OfflineState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Resolves when the network may have changed: back online, a new connection type, or a minute. */
function networkChange(): Promise<void> {
  return new Promise((done) => {
    const finish = () => {
      clearTimeout(timer);
      removeEventListener('online', finish);
      connection()?.removeEventListener('change', finish);
      done();
    };
    const timer = setTimeout(finish, RETRY_MS);
    addEventListener('online', finish);
    connection()?.addEventListener('change', finish);
  });
}

let lastActive = 0;
const active = () => (lastActive = performance.now());
const busy = () => document.hidden || performance.now() - lastActive < SETTLE_MS || audioInput.getState().status === 'live';
const ACTIVITY = ['pointerdown', 'keydown', 'wheel', 'visibilitychange'] as const;

/** Resolves at an idle moment with the player doing nothing: no recent touch or navigation, no live mic. */
async function quietMoment(): Promise<void> {
  for (;;) {
    if (!busy()) {
      await new Promise<void>((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 2000 }) : setTimeout(r, 250)));
      if (!busy()) return;
    }
    await delay(1000);
  }
}

async function ask(max: number, skip: readonly string[]): Promise<Report | null> {
  // Asked fresh each time: a version activated from another tab replaces the worker this page started with.
  const worker = (await navigator.serviceWorker.ready).active;
  if (!worker) return null;
  return new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => done(null), ANSWER_MS);
    port1.onmessage = (e: MessageEvent<Report>) => {
      clearTimeout(timer);
      done(e.data);
    };
    worker.postMessage({ type: 'fill', max, skip }, [port2]);
  });
}

/** The guitar format this browser plays, remembered from the last time one was learned; null until then. */
function knownFormat(): Format | null {
  // Without OfflineAudioContext the guitar can't decode Opus either way (learnFormat), so it's MP3.
  if (typeof OfflineAudioContext !== 'function') return 'mp3';
  try {
    const kept = localStorage.getItem(FORMAT_KEY);
    return FORMATS.find((f) => f === kept) ?? null;
  } catch {
    return null; // Storage blocked: learned again this launch (learnFormat).
  }
}

/** Learns the format by decoding one note (a download), and remembers it. Null when that note can't be had yet. */
async function learnFormat(): Promise<Format | null> {
  let format: Format;
  try {
    format = await (await import('../audio/guitar')).guitarCodec();
  } catch (err) {
    console.warn('Offline: the guitar’s format is unknown for now, so its notes wait.', err);
    return null;
  }
  try {
    localStorage.setItem(FORMAT_KEY, format);
  } catch (err) {
    console.warn('Offline: the guitar’s format can’t be remembered, so the next launch learns it again.', err);
  }
  return format;
}

/** What the fill leaves out: the guitars not in hand, and the other format, or both until this browser's is known. */
async function skipFor(format: Format | null): Promise<string[]> {
  if (!format) return [...FORMATS];
  const [{ otherGuitars }, kind] = await Promise.all([import('../audio/guitar'), guitarKind.ready()]);
  return [...FORMATS.filter((f) => f !== format), ...(await otherGuitars(kind))];
}

/**
 * Whether to ask the browser to keep the saved files. Chromium and Safari decide silently, in a tab too, so asking
 * there protects tab players from eviction for free. Firefox shows a permission prompt in a tab, so only
 * its installed app asks.
 */
export const asksToKeep = (ua: string, standalone: boolean) => standalone || !/Firefox\//.test(ua);

async function keepStorage() {
  if (!asksToKeep(navigator.userAgent, isStandalone()) || !navigator.storage?.persist || (await navigator.storage.persisted())) return;
  if (!(await navigator.storage.persist())) console.warn('Offline: the browser may clear Arpely’s saved files when space runs low.');
}

/** The worker didn't register: nothing is saved, so nothing claims it is. */
export const offlineUnavailable = () => set({ status: 'off' });

/** What a paused fill says, short enough for one line at 320 px (Settings and the welcome screen). */
export const pausedLabel = (why: 'data' | 'offline' | 'failed') => (why === 'offline' ? 'No connection' : 'Paused');

/** Whole megabytes saved, at least 1 once anything is. */
export const savedMb = (s: Saved) => Math.max(1, Math.round(s.saved / 1_000_000));

/** Resolves when a guitar other than `kind` is in hand. */
function guitarChange(kind: GuitarKind): Promise<void> {
  return new Promise((done) => {
    const stop = guitarKind.subscribe(() => {
      if (guitarKind.get() === kind) return;
      stop();
      done();
    });
  });
}

/** Starts the fill once the worker is active. Production only, called with the registration (update.ts). */
export async function fillOffline(): Promise<void> {
  ACTIVITY.forEach((type) => addEventListener(type, active, { capture: true, passive: true }));
  const unsubscribe = onNavigate(active);
  try {
    // Another guitar picked, during a run or after it, is saved too.
    for (;;) {
      const kind = await guitarKind.ready();
      await run();
      if (guitarKind.get() === kind) await guitarChange(kind);
    }
  } finally {
    ACTIVITY.forEach((type) => removeEventListener(type, active, { capture: true }));
    unsubscribe();
  }
}

async function run() {
  let format = knownFormat();
  // The first ask only reads the cache, so a launch with everything saved says so at once.
  let report = await ask(0, await skipFor(format));
  let stuck = 0;
  while (report && (report.left > 0 || !format)) {
    const why = held();
    if (why) {
      set({ status: 'paused', why, saved: report.saved, total: report.total });
      await networkChange();
      report = (await ask(0, await skipFor(format))) ?? report;
      continue;
    }
    set({ status: 'saving', saved: report.saved, total: report.total });
    await quietMoment();
    if (!format && !(format = await learnFormat())) {
      await delay(RETRY_MS);
      continue;
    }
    const next = await ask(BATCH, await skipFor(format));
    if (next?.error === 'full') return set({ status: 'full', saved: next.saved, total: next.total });
    if (!next || (next.failed && next.saved <= report.saved)) {
      // A file that keeps failing (removed by a newer deploy, a server error) stops the fill until the next launch.
      if (++stuck >= GIVE_UP) {
        console.error('Offline: the background save keeps failing; it tries again next launch.');
        return set({ status: 'paused', why: 'failed', saved: report.saved, total: report.total });
      }
      await delay(RETRY_MS);
    } else stuck = 0;
    report = next ?? report;
  }
  if (!report) return set({ status: 'paused', why: 'failed', saved: 0, total: 0 });
  set({ status: 'ready', saved: report.saved, total: report.total });
  await keepStorage();
}
