import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { holdInert } from '../ui/inert';
import { holdBoot } from './boot';
import { CaretRight, Check } from '../ui/icons';
import { installWanted } from './firstVisit';
import { isStandalone, nudgeDue, useInstall, useInstallAnswers } from './installState';

/*
 * The install screens and their QR encoder load on demand: most visits never show them, and they are
 * a screen-sized chunk plus uqr. What stays in the main bundle is only what decides whether one is due.
 */

type Screens = typeof import('./Install');
type InstallModule = { [K in 'InstallScreen' | 'WelcomeScreen' | 'InstallSheet' | 'InstallNudge']: ComponentType<Parameters<Screens[K]>[0]> };

/** Stands in for a full-screen step whose chunk failed: moves on once, as its Continue would. */
function Skip({ onContinue }: { onContinue: () => void }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    onContinue();
  }, [onContinue]);
  return null;
}
const nothing = () => null;

// A failed fetch (a flaky first visit) skips the screens rather than taking the app down with it. The
// failure isn't kept here, but Chromium caches a failed import() for its URL, so in practice a reload recovers.
let loaded: InstallModule | null = null;
let loading: Promise<InstallModule> | null = null;
export const loadInstall = () =>
  (loading ??= import('./Install').then(
    (m) => (loaded = m),
    (err: unknown): InstallModule => {
      console.error('Could not load the install screens', err);
      loading = null;
      return { InstallScreen: Skip, WelcomeScreen: Skip, InstallSheet: nothing, InstallNudge: nothing };
    },
  ));

export function prefetchInstall() {
  if (installWanted()) void loadInstall();
}
prefetchInstall();

/** Covers the app, inert, while the full-screen ones load: on a first visit nothing is precached yet. On a launch the
    launch screen stays over it (boot.ts). */
export function Covering() {
  useEffect(() => holdInert(document.getElementById('root')), []);
  useLayoutEffect(holdBoot, []);
  return <div aria-hidden className="fixed inset-0 z-50 bg-canvas" />;
}
export const InstallScreen = lazy(() => loadInstall().then((m) => ({ default: m.InstallScreen })));
export const WelcomeScreen = lazy(() => loadInstall().then((m) => ({ default: m.WelcomeScreen })));
const InstallSheet = lazy(() => loadInstall().then((m) => ({ default: m.InstallSheet })));

/** Today's one reminder (I3), fetched only on a visit it can show on. Install.tsx makes the full check. */
export function InstallNudge({ desk = false }: { desk?: boolean }) {
  const state = useInstallAnswers();
  const [due] = useState(() => nudgeDue(state));
  // Rendered directly, not through lazy(): lazy suspends for a tick even when the chunk is already here.
  const [mod, setMod] = useState(loaded);
  useEffect(() => {
    if (due && !mod) void loadInstall().then(setMod);
  }, [due, mod]);
  if (!due || !mod) return null;
  return <mod.InstallNudge desk={desk} />;
}

/** Settings > App: Install app in a tab (opens the sheet), App installed when running as the app. */
export function InstallRow() {
  const { installed } = useInstall();
  const [open, setOpen] = useState(false);
  // The sheet's chunk loads on the first tap and stays mounted after, so later opens are instant.
  const [used, setUsed] = useState(false);
  if (installed || isStandalone()) {
    return (
      <div className="flex min-h-11 items-center gap-3">
        <span className="flex-1 text-body">App installed</span>
        <Check size={20} weight="bold" className="text-ok" aria-hidden />
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setUsed(true);
          setOpen(true);
        }}
        className="press hover-fill -mx-2 flex min-h-11 w-[calc(100%+--spacing(4))] items-center gap-3 rounded-xl px-2 text-left"
      >
        <span className="flex-1 text-body">Install app</span>
        <CaretRight size={16} weight="bold" className="text-label3-graphic" aria-hidden />
      </button>
      {used && (
        <Suspense fallback={null}>
          <InstallSheet open={open} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
