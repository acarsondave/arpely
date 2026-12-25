// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ROUTES } from '../app/router';
import { mount } from '../app/testDom';
import { clearRun, loadRun, newRun, saveRun } from '../plan/run';
import { clearSessionPlan, setSessionPlan, type SessionPlan } from '../plan/session';
import { library } from '../store/library';
import { Practice } from './Practice';

type Rec = { seconds: number; saving: boolean; stop: () => Promise<boolean> };
const filming = vi.hoisted(() => ({ rec: null as Rec | null }));
vi.mock('./film', async (original) => ({ ...(await original<typeof import('./film')>()), useRec: () => filming.rec }));

const tasks = ['a', 'b'].map((id) => ({ id, title: id, drill: 'none' as const, seconds: 60, note: '' }));
const plan = (): SessionPlan => ({ mode: 'coached', routineId: 'r', routineName: 'R', tasks, createdAt: Date.now() });

beforeEach(async () => {
  await library.load();
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  filming.rec = null;
  clearRun();
  clearSessionPlan();
  window.history.replaceState(null, '', '/');
});

const button = (el: HTMLElement, name: RegExp) => [...el.querySelectorAll('button')].find((b) => name.test(`${b.getAttribute('aria-label') ?? ''} ${b.textContent}`));

/** Opens the session on task `at` and waits, a second at a time, until its result is up. */
async function toResult(at: number) {
  const p = plan();
  setSessionPlan(p);
  if (at) saveRun({ ...newRun(p), at, results: { a: { outcome: 'done', seconds: 60 } } });
  const view = mount(<Practice />);
  await act(async () => undefined);
  if (at) act(() => button(view.el, /Resume/)?.click());
  for (let s = 0; s < 120 && !button(view.el, /keep the better result/); s++) await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(button(view.el, /keep the better result/)).toBeDefined();
  return { p, view };
}

const exitOf = (el: HTMLElement) => button(el, /Exit\. Your place/);
const press = (go: () => void) => act(async () => go());

it.each(['the button', 'Esc'])('Exit by %s ticks the task and reopens the session on the next one', async (by) => {
  const mark = vi.spyOn(library, 'markDone').mockResolvedValue(undefined as never);
  const { p, view } = await toResult(0);
  expect(view.el.querySelectorAll('[role=progressbar][aria-label^="Task"]')).toHaveLength(1);
  await press(() => (by === 'Esc' ? window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) : exitOf(view.el)?.click()));
  expect(mark.mock.calls.map((c) => c[0])).toEqual([['a']]);
  expect(loadRun(p)?.at).toBe(1);
  expect(window.location.pathname).toBe(ROUTES.today.path);
  view.unmount();
});

it('Exit on the last result finishes the session, with no place left to resume', async () => {
  const mark = vi.spyOn(library, 'markDone').mockResolvedValue(undefined as never);
  const { p, view } = await toResult(1);
  expect(exitOf(view.el)).toBeUndefined();
  await press(() => view.el.querySelector<HTMLElement>('header [aria-label="Finish"]')?.click());
  expect(mark.mock.calls.map((c) => c[0])).toEqual([['b']]);
  expect(loadRun(p)).toBeNull();
  expect(button(view.el, /Done/)).toBeDefined();
  view.unmount();
});

it('a tick that can’t be saved holds the result to say so, and the next Exit leaves', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const mark = vi.spyOn(library, 'markDone').mockRejectedValue(new Error('full'));
  const { p, view } = await toResult(0);
  await press(() => exitOf(view.el)?.click());
  expect(view.el.querySelector('[role=alert]')?.textContent).toBeTruthy();
  expect(loadRun(p)?.at).toBe(0);
  // The countdown to Rest waits too, so the message can be read.
  for (let s = 0; s < 15; s++) await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(button(view.el, /keep the better result/)).toBeDefined();
  expect(mark).toHaveBeenCalledTimes(1);
  await press(() => exitOf(view.el)?.click());
  expect(loadRun(p)?.at).toBe(1);
  view.unmount();
});

it('while Exit waits for a take, neither the countdown nor Skip moves the session on', async () => {
  const mark = vi.spyOn(library, 'markDone').mockResolvedValue(undefined as never);
  let kept: (ok: boolean) => void = () => undefined;
  const rec: Rec = { seconds: 5, saving: false, stop: () => ((rec.saving = true), new Promise((done) => (kept = done))) };
  filming.rec = rec;
  const { p, view } = await toResult(0);
  await press(() => exitOf(view.el)?.click());
  for (let s = 0; s < 15; s++) await act(() => vi.advanceTimersByTimeAsync(1000));
  await press(() => button(view.el, /Skip/)?.click());
  expect(mark).not.toHaveBeenCalled();
  // Rest has an Exit too, so only the result's own Again proves nothing moved.
  expect(button(view.el, /keep the better result/)).toBeDefined();
  await press(() => kept(true));
  expect(mark.mock.calls.map((c) => c[0])).toEqual([['a']]);
  expect(loadRun(p)?.at).toBe(1);
  view.unmount();
});

it('while the tick is still saving, a second Exit and the countdown do nothing', async () => {
  let saved: () => void = () => undefined;
  const mark = vi.spyOn(library, 'markDone').mockImplementation(() => new Promise((done) => (saved = () => done(undefined as never))));
  const { p, view } = await toResult(0);
  await press(() => exitOf(view.el)?.click());
  await press(() => exitOf(view.el)?.click());
  for (let s = 0; s < 15; s++) await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(mark).toHaveBeenCalledTimes(1);
  expect(button(view.el, /keep the better result/)).toBeDefined();
  await press(() => saved());
  expect(loadRun(p)?.at).toBe(1);
  expect(window.location.pathname).toBe(ROUTES.today.path);
  view.unmount();
});
