import { StrictMode, startTransition, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CrashBoundary } from './Crash';
import { registerServiceWorker } from './update';
import { listenForInstall } from './installState';
import { resumeAccount } from '../account/session';
import { settleLaunchUrl } from './launch';
import { bootReady } from './boot';
import { readyToDraw } from './readyToDraw';
import { openFixture } from './openFixture';
import './eager';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// An old /app address shows the same screen under its new one; a fresh launch of the installed app
// starts on Today, whichever page it was added from.
settleLaunchUrl();

/** Outside the crash boundary, so a first render that crashes still clears the launch screen off its crash screen. */
function Started() {
  useEffect(bootReady, []);
  return null;
}

const render = () => {
  // From here the crash screen owns errors; before it, theme-boot.js brings the intro back.
  document.documentElement.setAttribute('data-app', '');
  // The served description of Arpely (index.html), for readers and crawlers without the app.
  document.getElementById('intro')?.remove();
  // A transition, so React draws in short slices: in one go, the first draw held a slow phone's main thread.
  startTransition(() =>
    createRoot(root).render(
      <StrictMode>
        <Started />
        <CrashBoundary>
          <App />
        </CrashBoundary>
      </StrictMode>,
    ),
  );
};

// Fixture mode for the design comparison (src/app/fixtures.ts). The condition is a build-time
// constant, so a production build drops this branch and the fixtures chunk with it.
if ((import.meta.env.DEV || import.meta.env.MODE === 'fixture') && new URLSearchParams(location.search).has('case')) {
  void openFixture(root).then(render);
} else {
  // Before the first render: Chromium fires its install offer early, before any screen asks for it.
  listenForInstall();
  void readyToDraw().then(render);
  registerServiceWorker();
  resumeAccount();
}
