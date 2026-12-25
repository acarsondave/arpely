import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNewPageAtTop } from './pageTop';
import { DeskShell } from './DeskShell';
import { PhoneShell } from './PhoneShell';
import { NOT_FOUND } from './notFound';
import { matchRoute, usePathname, useSearch } from './router';
import { useDocumentTitle } from './documentTitle';
import { PaneHeader, ReadingWidth } from '../ui/panes';
import { useDesktop } from '../ui/media';
import { needsOnboarding } from '../onboard/trigger';
import { SetupGate } from '../onboard/SignInOffer';
import { library as store, useLibrary } from '../store/library';
import { Covering, InstallScreen, WelcomeScreen } from './installEntry';
import { takeHandoff, useInstallAnswers, useStandalone, writeHandoff, writeInstallState } from './installState';
import { closeChordCheck, isChordCheck } from './chordCheck';
import { entryScreen } from './entry';
import { useReminderClock } from './reminder';
import { useScreen } from './screens';
import { loadOnboarding, useFirstVisit } from './firstVisit';

const Onboarding = lazy(loadOnboarding);

export function App() {
  const pathname = usePathname();
  const route = matchRoute(pathname);
  const desktop = useDesktop();
  useReminderClock();
  const search = useSearch();
  const screen = useScreen(route?.id);
  const shown = route ? screen(search) : NOT_FOUND;
  const title = shown.title ?? route?.title ?? 'Not found';
  const library = useLibrary();
  // Only Today opens first-run setup, so a deep link to Settings or Songs still lands where it points.
  const onboarding = route?.id === 'today' && needsOnboarding(library);
  const install = useInstallAnswers();
  const standalone = useStandalone();
  const entry = entryScreen(route?.id === 'today', library, install, standalone);
  // A full-screen step hides the page completely, so it isn't drawn until the step goes: on a phone's first visit,
  // drawing Today under the install step held up the step itself. The shell stays, so only the page mounts late.
  const page = entry ? { ...shown, sub: undefined, body: null } : shown;
  const welcome = entry === 'welcome';
  // Taken once as the installed app opens, so the cookie goes even when the welcome never shows.
  const [carried] = useState(() => (standalone ? takeHandoff() : null));
  const [welcomeError, setWelcomeError] = useState(false);
  // Carry only into a setup that hasn't started: on Chromium the tab and the app share storage, and that progress is newer.
  const fresh = !library.onboarding || (library.onboarding.step <= 1 && !library.onboarding.chords.length);
  const carry = welcome && fresh ? carried : null;
  // Enter can repeat on the welcome's Continue while the carried answers save; a ref sees a repeat in the same frame.
  const saving = useRef(false);

  // Safari copies only cookies into an app added to the Home Screen or Dock, so setup's answers ride along in one.
  useEffect(() => {
    if (library.onboarding && !standalone) writeHandoff(library.onboarding);
  }, [library.onboarding, standalone]);

  useFirstVisit(route?.id === 'today', onboarding, library.status === 'ready' ? library.routines.length > 0 : null);
  useDocumentTitle(route);

  useNewPageAtTop(pathname);

  return (
    <>
      {desktop ? (
        <DeskShell active={route && page.immersive ? { ...route, immersive: true } : route} bare={page.bare}>
          {page.full ? (
            page.body
          ) : (
            <ReadingWidth size="wide" align="start" className="px-8 pt-5 pb-12">
              <PaneHeader title={title} sub={page.sub} className="mb-6" />
              {page.body}
            </ReadingWidth>
          )}
        </DeskShell>
      ) : page.bare ? (
        <main className="h-full bg-canvas text-label">{page.body}</main>
      ) : (
        <PhoneShell active={route} title={title} sub={page.sub}>
          {/* Today and the tuner bring their own first margin; the other pages keep the
              20px gap the shell used to add under the large title. */}
          {route?.id === 'today' || route?.id === 'tuner' ? page.body : <div className="pt-5">{page.body}</div>}
        </PhoneShell>
      )}
      {entry === 'boot' && <Covering />}
      {entry === 'setup' && (
        <SetupGate>
          <Suspense fallback={<Covering />}>
            <Onboarding />
          </Suspense>
        </SetupGate>
      )}
      {route?.id === 'progress' && isChordCheck(search) && (
        <Suspense fallback={<Covering />}>
          <Onboarding place={{ close: closeChordCheck }} />
        </Suspense>
      )}
      {/* The install screens load on demand (installEntry.tsx). On a first visit the chunk comes from the network,
          so a blank canvas covers the app until it lands rather than the shell showing first. */}
      <Suspense fallback={<Covering />}>
        {entry === 'install' && <InstallScreen onContinue={() => writeInstallState({ skipped: Date.now() })} />}
        {welcome && (
          <WelcomeScreen
            carried={carry}
            setup={onboarding}
            onContinue={() => {
              // Setup's answers from the tab land as an open setup at C1: the mic is asked here, in the app.
              if (!(carry && onboarding)) return writeInstallState({ welcomed: true });
              if (saving.current) return;
              saving.current = true;
              setWelcomeError(false);
              store
                .setOnboarding({ status: 'open', step: 1, chords: carry.chords, heard: carry.heard, module: carry.module, mic: false })
                .then(() => writeInstallState({ welcomed: true }))
                .catch((err: unknown) => {
                  // Not marked welcomed, so the screen stays and Carry on can be tried again.
                  console.error('Could not save the carried setup answers', err);
                  setWelcomeError(true);
                })
                .finally(() => {
                  saving.current = false;
                });
            }}
            error={welcomeError}
          />
        )}
      </Suspense>
    </>
  );
}
