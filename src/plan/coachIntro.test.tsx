// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import type { LibraryState } from '../store/library';
import { dateKey, type Task } from '../store/model';
import type { Run } from './run';
import type { SessionPlan } from './session';

const calls: string[][] = [];
vi.mock('../audio/coach', () => ({ has: () => false, say: (keys: string[]) => (calls.push(keys), 1), prepare: (lines: () => string[]) => void calls.push(lines()), stopCoach: () => undefined }));
vi.mock('../account/session', () => ({ useAccount: () => ({ status: 'signedout' }) }));
let lib: LibraryState;
vi.mock('../store/library', async (real) => ({ ...(await real<typeof import('../store/library')>()), useLibrary: () => lib }));
const { arrived, arriving } = await import('../account/signingIn');
const { prepareOpening } = await import('./coachIntro');
const { useOpening } = await import('./useOpening');
const { sayIntro } = await import('../practice/coachSpeech');

const ago = (n: number) => dateKey(new Date(new Date().setDate(new Date().getDate() - n)));
const library = (...days: string[]) => ({ status: 'ready', days: new Map(days.map((date) => [date, { date, marks: { t: {} } }])) }) as unknown as LibraryState;
const task = { drill: 'picking' } as Task;
afterEach(() => arrived());

describe("a coached session's opening", () => {
  it('is loaded ahead as the same lines it then says', () => {
    for (const mode of ['coached', 'quick']) for (const l of [library(), library(ago(9)), library(ago(1))]) {
      const plan = { mode, tasks: [task] } as unknown as SessionPlan;
      prepareOpening(task, plan.mode, l, 'signedout');
      sayIntro(plan, { planAt: 0, at: 0, results: {} } as unknown as Run, l, 'signedout');
      expect(calls.at(-1)).toEqual(calls.at(-2));
    }
  });

  it('greets as new again once a sign-in on its way has failed', async () => {
    lib = library();
    const hook = mountHook(() => useOpening(task));
    expect(calls.at(-1)?.[0]).toBe('first_run');
    let fail: (e: unknown) => void = () => {};
    let asked: Promise<void> | undefined;
    act(() => void (asked = arriving(new Promise<void>((_, no) => (fail = no)))));
    expect(calls.at(-1)?.[0]).toBe('session_start');
    await act(async () => {
      fail(new Error('wrong password'));
      await asked?.catch(() => {});
    });
    expect(calls.at(-1)?.[0]).toBe('first_run');
    hook.unmount();
  });
});
