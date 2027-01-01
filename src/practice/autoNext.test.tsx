// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';

/** When the coach's line ends, on the page's clock. */
const coach = vi.hoisted(() => ({ over: 0, stopped: 0 }));
vi.mock('../audio/coach', () => ({ coachLeft: () => Math.max(0, coach.over - performance.now()), stopCoach: () => void coach.stopped++ }));
const { AUTO_NEXT, useAutoNext } = await import('./result');

let left = 0;
let again = () => {};
const onNext = vi.fn();
function Probe() {
  const [n, restart] = useAutoNext(true, onNext);
  useEffect(() => {
    left = n;
    again = restart;
  });
  return null;
}
const wait = (seconds: number) => act(async () => vi.advanceTimersByTimeAsync(seconds * 1000));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
  coach.over = coach.stopped = 0;
  onNext.mockClear();
});
afterEach(() => void vi.useRealTimers());

it('moves on when its seconds are up, whatever short line was said', async () => {
  coach.over = performance.now() + 5000;
  const view = mount(<Probe />);
  await wait(AUTO_NEXT - 1);
  expect([left, onNext.mock.calls.length]).toEqual([1, 0]);
  await wait(1);
  expect(onNext).toHaveBeenCalledTimes(1);
  view.unmount();
});

it('waits out a line longer than its seconds, and no longer', async () => {
  coach.over = performance.now() + 9900;
  const view = mount(<Probe />);
  await wait(9);
  expect(onNext).not.toHaveBeenCalled();
  await wait(1);
  expect(onNext).toHaveBeenCalledTimes(1);
  view.unmount();
});

it('quiets the coach and starts over on Again', async () => {
  const view = mount(<Probe />);
  await wait(3);
  act(() => again());
  expect([left, coach.stopped]).toEqual([AUTO_NEXT, 1]);
  view.unmount();
});

it('takes no longer on a page too busy to run its timers on time', async () => {
  let lost = 0;
  const now = performance.now.bind(performance);
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now() + lost);
  const view = mount(<Probe />);
  const from = performance.now();
  // The page runs 250 ms of timers in every 420.
  while (!onNext.mock.calls.length && performance.now() - from < 20_000) {
    lost += 170;
    await act(async () => vi.advanceTimersByTimeAsync(250));
  }
  expect(performance.now() - from).toBeLessThan((AUTO_NEXT + 0.5) * 1000);
  clock.mockRestore();
  view.unmount();
});
