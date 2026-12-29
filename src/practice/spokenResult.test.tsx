// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { clearRun } from '../plan/run';
import { clearSessionPlan, setSessionPlan, type SessionPlan } from '../plan/session';
import { library } from '../store/library';

/** What the coach has said, in order; `line` is what is being said and nothing has stopped. */
const coach = vi.hoisted(() => ({ said: [] as string[], line: '' }));
vi.mock('../audio/coach', async (original) => ({
  ...(await original<object>()),
  has: () => true,
  prepare: () => undefined,
  say: (keys: string[]) => {
    coach.line = keys.join(' ');
    coach.said.push(coach.line);
    return 1;
  },
  stopCoach: () => void (coach.line = ''),
  sleepCoach: () => void (coach.line = ''),
  coachLeft: () => 0,
  dropUnsaid: () => undefined,
}));
// An ear sitting of one lesson, scored as if questions had been answered.
vi.mock('../ear/path', async (original) => ({ ...(await original<object>()), today: () => [{ kind: 'about', seconds: 30 }] }));
vi.mock('../drills/earPlan', async (original) => ({ ...(await original<object>()), earScore: () => ({ value: 5, unit: '% 5ths' }) }));
const { Practice } = await import('./Practice');

beforeEach(async () => {
  await library.load();
  vi.spyOn(library, 'markDone').mockResolvedValue(undefined as never);
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  coach.said.length = 0;
  coach.line = '';
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  clearRun();
  clearSessionPlan();
});

const button = (el: HTMLElement, name: RegExp) => [...el.querySelectorAll('button')].find((b) => name.test(`${b.getAttribute('aria-label') ?? ''} ${b.textContent}`));
const AGAIN = /keep the better result/;
/** Two tasks, the first played out to its result. */
async function toResult(mode: SessionPlan['mode'], drill: 'none' | 'ear') {
  const tasks = ['a', 'b'].map((id) => ({ id, title: id, drill, seconds: 30, note: '' }));
  setSessionPlan({ mode, routineId: 'r', routineName: 'R', tasks, ...(mode === 'quick' && { routine: tasks }), createdAt: Date.now() } as SessionPlan);
  const view = mount(<Practice />);
  await act(async () => undefined);
  for (let s = 0; s < 120 && !button(view.el, AGAIN); s++) {
    await act(() => vi.advanceTimersByTimeAsync(1000));
    if (drill === 'ear') await act(async () => button(view.el, /^\s*(Start|Next)/)?.click());
  }
  expect(button(view.el, AGAIN)).toBeDefined();
  return view;
}

it.each(['coached', 'quick'] as const)('says how a drill went while its result is up, in a %s session', async (mode) => {
  const view = await toResult(mode, 'none');
  expect(coach.said.at(-1)).toBe('task_done');
  view.unmount();
});

it.each(['none', 'ear'] as const)('goes quiet on Again, so it never talks over the next take (%s)', async (drill) => {
  const view = await toResult('coached', drill);
  expect(coach.line).toBe('task_done');
  await act(async () => button(view.el, AGAIN)?.click());
  expect(button(view.el, AGAIN)).toBeUndefined();
  expect(coach.line).toBe('');
  view.unmount();
});
