// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { clearRun } from '../plan/run';
import { clearSessionPlan, setSessionPlan } from '../plan/session';
import { library } from '../store/library';
import { Practice } from './Practice';

const TALK_MS = 4000;
let tellLate: ((ms: number) => void) | undefined;
vi.mock('../audio/coach', async (real) => ({
  ...(await real<typeof import('../audio/coach')>()),
  say: (_: string[], { late }: { late?: (ms: number) => void } = {}) => ((tellLate = late), TALK_MS),
}));

afterEach(() => {
  clearRun();
  clearSessionPlan();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

/** How long after the intro opens the count starts, in ms, when its lines report `late`. */
async function countAt(late: number): Promise<number> {
  await library.load();
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
  const tasks = [{ id: 'a', title: 'Timer', drill: 'none' as const, seconds: 60, note: '' }, { id: 'b', title: 'Timer', drill: 'none' as const, seconds: 60, note: '' }];
  setSessionPlan({ mode: 'coached', routineId: 'r', routineName: 'R', tasks, createdAt: Date.now() });
  tellLate = undefined;
  const view = mount(<Practice />);
  let ms = 0;
  let toldAt = -1;
  while (!document.body.textContent?.includes('Starting in 3') && ms < 12_000) {
    await act(async () => vi.advanceTimersByTimeAsync(50));
    ms += 50;
    if (tellLate && toldAt < 0) {
      toldAt = ms;
      if (late) await act(async () => tellLate?.(late));
    }
  }
  expect(toldAt).toBeGreaterThan(0);
  view.unmount();
  vi.useRealTimers();
  clearRun();
  return ms - toldAt;
}

it('moves the count by as much as the coach is late, so it never talks into 3, 2, 1', async () => {
  const onTime = await countAt(0);
  expect(onTime).toBeGreaterThan(TALK_MS - 200);
  const moved = (await countAt(1200)) - onTime;
  expect(moved).toBeGreaterThanOrEqual(1150);
  expect(moved).toBeLessThanOrEqual(1250);
});
