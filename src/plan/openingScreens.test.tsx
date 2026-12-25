// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { coachVoice } from '../app/coachVoice';
import { mount } from '../app/testDom';
import Onboarding from '../onboard/Onboarding';
import { library } from '../store/library';
import { Today } from '../today/Today';

/** What the coach was last asked to load. */
let loaded: string[] = [];
let desk = true;
vi.mock('../audio/coach', async (real) => ({ ...(await real<typeof import('../audio/coach')>()), prepare: (lines: () => string[]) => void (loaded = lines()) }));
vi.mock('../ui/exit', () => ({ ExitGhost: () => null })); // A closing sheet's way out reads the stylesheet, which isn't loaded here.
vi.mock('../ui/media', async (real) => ({ ...(await real<typeof import('../ui/media')>()), useDesktop: () => desk }));

const settle = () => act(async () => void (await new Promise((ok) => setTimeout(ok, 20))));
const button = (name: RegExp) => [...document.querySelectorAll('button')].find((b) => name.test(b.textContent ?? '') || name.test(b.getAttribute('aria-label') ?? ''));
const press = async (name: RegExp) => {
  const b = button(name);
  if (!b) throw new Error(`No ${String(name)} button`);
  act(() => b.click());
  await settle();
};
const TASKS = [
  { id: 'a', title: 'Alternate picking', drill: 'picking' as const, seconds: 60, note: '' },
  { id: 'b', title: 'Free play', drill: 'none' as const, seconds: 60, note: '' },
];

beforeEach(async () => {
  loaded = [];
  await library.load();
  if (!library.get().routines.length) await library.createRoutine({ name: 'R', chords: [], tasks: TASKS }, true);
  const { routines, quick } = library.get();
  const id = routines[0]?.id;
  if (id && !quick[id]) await library.rememberQuick(id, ['b']);
});
afterEach(() => coachVoice.set(true));

it('setup loads the opening of the session its last step starts', async () => {
  await library.setOnboarding({ status: 'open', step: 3, chords: [], heard: [], module: null, mic: false });
  const view = mount(<Onboarding />);
  await settle();
  expect(loaded).toEqual(['first_run', expect.stringMatching(/^(intro_|changes_pair|trainer_chord)/)]);
  view.unmount();
});

it.each([true, false])("Today loads its session's opening, and Quick's own while Quick is open (desktop: %s)", async (wide) => {
  desk = wide;
  const view = mount(<Today />);
  await settle();
  expect(loaded).toEqual(['first_run', 'intro_picking']);
  await press(/^Quick/);
  expect(loaded).toEqual(['first_run', 'intro_timer']);
  // The library changing under an open Quick mustn't bring the coached opening back.
  await act(async () => void (await library.setOnboarding({ status: 'dismissed', step: 1, chords: [], heard: [], module: null, mic: false })));
  await settle();
  expect(loaded).toEqual(['first_run', 'intro_timer']);
  act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  await settle();
  expect(loaded).toEqual(['first_run', 'intro_picking']);
  view.unmount();
});

it('loads nothing while the coach is off', async () => {
  await coachVoice.set(false);
  loaded = ['untouched'];
  const view = mount(<Today />);
  await settle();
  expect(loaded).toEqual([]);
  view.unmount();
});
