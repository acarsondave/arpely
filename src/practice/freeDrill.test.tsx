// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { clearRun, loadRun } from '../plan/run';
import { clearSessionPlan, getSessionPlan, setSessionPlan, type SessionPlan } from '../plan/session';
import { library } from '../store/library';
import { Practice } from './Practice';

const keys = vi.hoisted(() => ({ now: {} as Record<string, () => void> }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: (map: Record<string, () => void>) => void (keys.now = map) }));

const START = 1_796_000_000_000;
const plan = (over: Partial<SessionPlan> = {}): SessionPlan => ({
  mode: 'task',
  routineId: '',
  routineName: 'Any drill',
  tasks: [{ id: 'free-none', title: 'Timer', drill: 'none', seconds: 60, note: '' }],
  free: true,
  createdAt: START,
  ...over,
});
const press = (k: string) => act(async () => keys.now[k]?.());
const play = (seconds: number) => act(async () => vi.advanceTimersByTimeAsync(seconds * 1000 + 300));
const mark = vi.spyOn(library, 'markDone');

async function open() {
  const m = mount(<Practice />);
  await act(async () => undefined);
  return m;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
  vi.spyOn(library, 'get').mockReturnValue({ ...library.get(), status: 'ready' });
  mark.mockReset().mockResolvedValue(undefined);
  history.replaceState(null, '', '/practice');
});
afterEach(() => {
  clearRun();
  clearSessionPlan();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

it('saves a free drill under its own mark with the time of every take, past a skipped Again and a reload', async () => {
  setSessionPlan(plan());
  let m = await open();
  await play(60);
  await press('a');
  await play(60);
  m.unmount();
  m = await open();
  await play(60);
  await press('a');
  await play(10);
  await press('s');
  // Solo, S has no button on the result, so it must not throw the takes away.
  await press('s');
  expect(mark).not.toHaveBeenCalled();
  expect(location.pathname).toBe('/practice');
  await press('Enter');
  expect(mark.mock.calls).toEqual([[[`free-none-${START}`], { seconds: 180 }]]);
  expect(location.pathname).toBe('/');
  expect(getSessionPlan()).toBeNull();
  m.unmount();
});

it.each([
  ['keeps the earlier take when an Again is skipped and S pressed once more', true, false],
  ['keeps it too when the skipped Again was counted first', true, true],
  ['drops a finished drill on S, as its Skip says', false, false],
])('coached, it %s', async (_, again, count) => {
  const tasks = ['a', 'b'].map((id) => ({ id, title: id, drill: 'none' as const, seconds: 60, note: '' }));
  const saved = plan({ mode: 'coached', free: false, tasks });
  setSessionPlan(saved);
  const m = await open();
  await play(30);
  while (!keys.now.a) await play(1);
  await play(60);
  if (again) {
    await press('a');
    await play(10);
    await press('s');
    expect(m.el.textContent).toContain('Earlier take kept');
    if (count) await act(async () => [...m.el.querySelectorAll('button')].find((x) => x.textContent === 'Count it as done')?.click());
  }
  await press('s');
  expect(mark.mock.calls).toEqual(again ? [[['a'], { score: undefined }]] : []);
  expect(loadRun(saved)?.results.a?.outcome).toBe(count ? 'counted' : again ? 'done' : 'skipped');
  m.unmount();
});

it('ticks a routine task by its own id, with no time of its own', async () => {
  setSessionPlan(plan({ free: false, tasks: [{ id: 'a', title: 'Warm up', drill: 'none', seconds: 60, note: '' }] }));
  const m = await open();
  await play(60);
  await press('Enter');
  expect(mark.mock.calls).toEqual([[['a'], { score: undefined }]]);
  m.unmount();
});

it('goes on to the practice room when no session is running, leaving nothing behind for Back', async () => {
  const before = history.length;
  const m = await open();
  expect([location.pathname, history.length]).toEqual(['/practice/free', before]);
  m.unmount();
});
