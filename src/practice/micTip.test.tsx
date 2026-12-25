// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { InputState } from '../audio/inputState';
import { clearRun } from '../plan/run';
import { clearSessionPlan, setSessionPlan } from '../plan/session';
import { library } from '../store/library';
import { getPref } from '../store/prefs';
import { Practice } from './Practice';

const mic = vi.hoisted(() => ({ state: { status: 'prompt' } as InputState }));
vi.mock('../audio/browser', async (real) => ({ ...(await real<typeof import('../audio/browser')>()), useInputState: () => mic.state }));

afterEach(() => {
  clearRun();
  clearSessionPlan();
  document.body.innerHTML = '';
});

/** Whether a first session, opening on a chord drill, asks for the mic in its intro. */
async function tipShows(state: InputState): Promise<boolean> {
  mic.state = state;
  await library.load();
  const tasks = [{ id: 'a', title: 'A to D', drill: 'changes' as const, seconds: 60, note: '', chords: ['A', 'D'] }];
  setSessionPlan({ mode: 'coached', routineId: 'r', routineName: 'R', tasks, createdAt: Date.now() });
  const view = mount(<Practice />);
  // The session reads this preference first, so its own read has answered once this one has.
  await act(async () => void (await getPref('micTipSeen')));
  expect(document.body.textContent).toContain('A to D');
  const shows = document.querySelector('[aria-label="Dismiss tip"]') !== null;
  view.unmount();
  return shows;
}

it('shows the mic tip when the browser is about to ask', async () => {
  expect(await tipShows({ status: 'prompt' })).toBe(true);
});

it.each<InputState>([{ status: 'off' }, { status: 'live', device: 'Built-in' }, { status: 'denied' }])('leaves the mic tip out when no question is coming ($status)', async (state) => {
  expect(await tipShows(state)).toBe(false);
});
