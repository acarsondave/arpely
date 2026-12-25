// @vitest-environment happy-dom
// @vitest-environment-options { "url": "http://localhost/" }
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { App } from './App';
import './Install'; // With setup, loaded up front so the steps don't race their own chunks.
import '../onboard/Onboarding';
import { useStandalone } from './installState';
import { mount, mountHook } from './testDom';

const todayDrawn = vi.hoisted(() => vi.fn());
vi.mock('./screens', () => ({
  useScreen: () => () => ({ body: <TodayProbe /> }),
}));
function TodayProbe() {
  todayDrawn();
  return <p data-today-probe>Today</p>;
}

const press = (name: string) =>
  act(async () => {
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(name) || b.getAttribute('aria-label') === name);
    if (!button) throw new Error(`No ${name} button`);
    button.click();
  });
const shows = (selector: string) =>
  vi.waitFor(
    async () => {
      await act(async () => {});
      expect(document.querySelector(selector)).not.toBeNull();
    },
    { timeout: 10_000 },
  );

// happy-dom loads no CSS, so the waits art.ts reads come from tokens.css on disk, as in art.test.
for (const [, name = '', value = ''] of readFileSync('src/app/tokens.css', 'utf8').matchAll(/(--dur-(?:hold-wait|art-stall)):\s*([^;]+);/g))
  document.documentElement.style.setProperty(name, value);

// First, while nobody has continued past the install step: that choice is kept for the page's life.
it.each([
  ['/', true],
  ['/app', true],
  ['/songs', false],
])('wants the install step early on %s: %s', async (path, wanted) => {
  const { installWanted } = await import('./firstVisit');
  history.replaceState(null, '', path);
  expect(installWanted()).toBe(wanted);
});

it("reads storage on a first visit though Today isn't drawn, and draws Today once setup closes", async () => {
  history.replaceState(null, '', '/');
  const app = mount(<App />);
  await shows('[data-install-screen] h1');
  expect(todayDrawn).not.toHaveBeenCalled();
  await press('Continue in browser');
  await shows('[data-setup] h1');
  expect(todayDrawn).not.toHaveBeenCalled();
  await press('Close setup');
  await shows('[data-today-probe]');
  app.unmount();
}, 30_000);

it('notices desktop Chrome moving the installed tab into its own window', () => {
  const query = window.matchMedia('(display-mode: standalone)');
  const spy = vi.spyOn(window, 'matchMedia').mockReturnValue(query);
  const matches = vi.spyOn(query, 'matches', 'get').mockReturnValue(false);
  const inApp = mountHook(useStandalone);
  expect(inApp.current()).toBe(false);
  matches.mockReturnValue(true);
  act(() => void query.dispatchEvent(new Event('change')));
  expect(inApp.current()).toBe(true);
  inApp.unmount();
  spy.mockRestore();
});

// Last: the library keeps its only routine, and the tests above need an empty one.
it("reads storage once at launch, and stops wanting the install step where a routine already lives", async () => {
  const [{ library }, { readForToday, installWanted }, { writeInstallState }] = await Promise.all([
    import('../store/library'),
    import('./firstVisit'),
    import('./installState'),
  ]);
  history.replaceState(null, '', '/');
  // The test above continued past the install step; this browser never has.
  writeInstallState({ skipped: undefined });
  expect(installWanted()).toBe(true);
  const load = vi.spyOn(library, 'load');
  await readForToday();
  // As a routine synced from another device: it lands without the install step ever being answered.
  await library.createRoutine({ name: 'Synced', chords: ['G'], tasks: [] });
  const app = mount(<App />);
  await shows('[data-today-probe]');
  expect(load).toHaveBeenCalledTimes(1);
  expect(installWanted()).toBe(false);
  app.unmount();
  load.mockRestore();
});
