// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { clearRun } from '../plan/run';
import { clearSessionPlan, setSessionPlan } from '../plan/session';
import { library } from '../store/library';
import { Practice } from './Practice';

afterEach(() => {
  clearRun();
  clearSessionPlan();
  vi.restoreAllMocks();
});

// The quiz's count reads its motion tokens, and no stylesheet is loaded here.
vi.mock('../ui/media', async (real) => ({ ...(await real<typeof import('../ui/media')>()), motionTiming: () => ({ duration: 0, easing: 'linear' }) }));

/** The session on one drill, with the library read by hand. */
async function session(drill: 'none' | 'chordtype') {
  const unread = library.get();
  vi.spyOn(library, 'load').mockResolvedValue(undefined);
  const get = vi.spyOn(library, 'get');
  setSessionPlan({ mode: 'task', routineId: '', routineName: 'R', tasks: [{ id: 'a', title: 'Drill', drill, seconds: 60, note: '' }], createdAt: Date.now() });
  const view = mount(<Practice />);
  await act(async () => undefined);
  const waiting = () => view.el.querySelector('[aria-busy]') !== null;
  const show = (status: 'ready' | 'loading' | 'failed') => {
    get.mockReturnValue({ ...unread, status });
    view.render(<Practice />);
    return waiting();
  };
  return { view, waiting, show };
}

it('starts a drill once the first read settles, failed or not, and keeps it up through a later read', async () => {
  const { view, waiting, show } = await session('none');
  expect(waiting()).toBe(true);
  expect(show('failed')).toBe(false);
  expect(show('loading')).toBe(false);
  expect(show('ready')).toBe(false);
  view.unmount();
});

it('restarts a drill that keeps a level when a failed read runs again, so a default level never overwrites the stored one', async () => {
  const { view, show } = await session('chordtype');
  expect(show('failed')).toBe(false);
  expect(show('loading')).toBe(true);
  view.unmount();
});
