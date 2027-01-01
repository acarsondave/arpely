import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { countOver, countStage, markCount } from './countLog';
import { liveSession } from './diagnostics';

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date', 'performance', 'setInterval', 'clearInterval'] }));
afterEach(() => void vi.useRealTimers());

type Row = { kind: string; targets: string[]; end: number | null; marks: [number, string, (string | number)?][]; frames: { data: number[] } };

it('keeps the wait before a drill: the screens, what was said, and a page held up', async () => {
  markCount('say', 'before any wait');
  countStage('rest', 'changes C E');
  markCount('seconds', 60);
  vi.advanceTimersByTime(60_000);
  countStage('intro', 'changes C E');
  markCount('say', 'changes_pair-C-E-0 4480');
  // The page runs nothing for two seconds, then the timer it owed.
  const now = performance.now.bind(performance);
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now() + 2000);
  vi.advanceTimersByTime(250);
  countOver('start');
  clock.mockRestore();
  markCount('say', 'after it');
  const [row, ...rest] = ((await liveSession())?.drills ?? []) as Row[];
  expect(rest).toEqual([]);
  expect(row).toMatchObject({ kind: 'count-in', targets: ['changes C E'], frames: { data: [] } });
  expect(row?.marks).toEqual([[0, 'rest'], [0, 'seconds', 60], [60_000, 'intro'], [60_000, 'say', 'changes_pair-C-E-0 4480'], [60_250, 'busy', '2000 ms, 2000 at once'], [60_250, 'end', 'start']]);
});
