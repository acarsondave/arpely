// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { UNDO_MS } from '../store/library';
import { UndoRow } from './rows';

// The Undo row clears itself when its time runs out; if that write fails, the row must say so rather than
// sit there silently (a swallowed `.catch`), and must not retry on its own.
const dismissUndo = vi.hoisted(() => vi.fn(() => Promise.reject(new Error('disk full'))));
vi.mock('../store/library', async (real) => ({
  ...(await real<typeof import('../store/library')>()),
  library: { dismissUndo, undo: () => Promise.resolve() },
}));

afterEach(() => void vi.useRealTimers());

it('shows why a timed-out Undo row could not clear itself, and asks once', async () => {
  vi.useFakeTimers();
  const { el, unmount } = mount(<UndoRow undo={{ at: Date.now() } as never} label="Task deleted" />);
  expect(el.textContent).toContain('Task deleted');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(UNDO_MS + 10);
  });
  expect(el.querySelector('[role="status"]')?.textContent).toContain('couldn’t be saved');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(UNDO_MS);
  });
  expect(dismissUndo).toHaveBeenCalledTimes(1);
  unmount();
});
