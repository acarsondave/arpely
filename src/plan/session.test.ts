import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearRun, loadRun } from './run';
import { clearSessionPlan, getSessionPlan, setSessionPlan, type SessionPlan } from './session';

const plan: SessionPlan = { mode: 'coached', routineId: 'r', routineName: 'R', tasks: [{ id: 't', title: 'T', drill: 'none', seconds: 60, note: '' }], createdAt: 1 };
const real = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');

afterEach(() => {
  if (real) Object.defineProperty(globalThis, 'sessionStorage', real);
  else Reflect.deleteProperty(globalThis, 'sessionStorage');
  vi.restoreAllMocks();
});

describe('the session handover when storage refuses', () => {
  it('reads blocked storage as no session instead of throwing in render', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      get() {
        throw new DOMException('Access is denied for this document.', 'SecurityError');
      },
    });
    clearSessionPlan();
    clearRun();
    expect(getSessionPlan()).toBeNull();
    expect(loadRun(plan)).toBeNull();
  });

  it('still hands the plan to Practice when it can’t be stored', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const refuse = () => { throw new DOMException('Out of space.', 'QuotaExceededError'); };
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => null, setItem: refuse, removeItem: () => undefined } });
    setSessionPlan(plan);
    expect(getSessionPlan()).toEqual(plan);
  });
});
