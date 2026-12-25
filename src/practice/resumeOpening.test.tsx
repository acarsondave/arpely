// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { arriving } from '../account/signingIn';
import { mount } from '../app/testDom';
import { clearRun, newRun, saveRun } from '../plan/run';
import { clearSessionPlan, setSessionPlan, type SessionPlan } from '../plan/session';
import { library } from '../store/library';
import { Practice } from './Practice';

let loaded: string[] = [];
vi.mock('../audio/coach', async (real) => ({ ...(await real<typeof import('../audio/coach')>()), prepare: (lines: () => string[]) => void (loaded = lines()) }));

afterEach(() => {
  clearRun();
  clearSessionPlan();
  vi.useRealTimers();
});

it("the resume card loads Start over's hello, again when a sign-in on its way fails", async () => {
  const tasks = (['picking', 'none'] as const).map((drill, i) => ({ id: `t${i}`, title: drill, drill, seconds: 60, note: '' }));
  const plan: SessionPlan = { mode: 'coached', routineId: 'r', routineName: 'R', tasks, createdAt: Date.now() };
  await library.load();
  await library.markDone(['t0']);
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 9 * 86_400_000 });
  setSessionPlan(plan);
  saveRun({ ...newRun(plan), at: 1, results: { t0: { outcome: 'done', seconds: 60 } } });
  let fail: (err: Error) => void = () => {};
  const signIn = arriving(new Promise<void>((_, no) => void (fail = no))).catch(() => undefined);
  const view = mount(<Practice />);
  await act(async () => undefined);
  expect(loaded).toEqual(['last_task', 'intro_timer', 'session_start', 'intro_picking']);
  await act(async () => {
    fail(new Error('offline'));
    await signIn;
  });
  expect(loaded).toEqual(['last_task', 'intro_timer', 'returning', 'intro_picking']);
  view.unmount();
});
