// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { followLegacy } from './legacyFollow';

const legacy = vi.hoisted(() => ({ catchUpLegacy: vi.fn() }));
vi.mock('./legacySync', () => legacy);

const settle = () => new Promise((r) => setTimeout(r, 0));
let now = 1_790_000_000_000;
/** Coming back to the app after `away`, which fires more than one event. */
const back = (away = 60_000) => {
  now += away;
  window.dispatchEvent(new Event('focus'));
  document.dispatchEvent(new Event('visibilitychange'));
  return settle();
};
let live = true;
const changed = vi.fn();
const follow = () => (followLegacy({} as Parameters<typeof followLegacy>[0], 'u1', vi.fn(), () => live, changed), settle());

beforeEach(async () => {
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  // Ends the follow the test before left listening.
  live = false;
  await back();
  live = true;
  changed.mockClear();
  legacy.catchUpLegacy.mockReset().mockResolvedValue({ marks: 0, changed: 0 });
});

it('asks on each return, once per return, and says so only when something came across', async () => {
  await follow();
  expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(1);
  expect(changed).not.toHaveBeenCalled();
  legacy.catchUpLegacy.mockResolvedValue({ marks: 1, changed: 1 });
  await back();
  expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(2);
  expect(changed).toHaveBeenCalledTimes(1);
  // Switching windows back and forth is one return.
  await back(5000);
  expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(2);
  // A clock put back three hours doesn't silence it for three hours.
  await back(-10_800_000);
  expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(3);
});

it('leaves a failed read, or a return made offline, to the next return or reconnect', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  legacy.catchUpLegacy.mockRejectedValueOnce(new Error('unavailable'));
  await follow();
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  await back();
  expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(1);
  online.mockRestore();
  legacy.catchUpLegacy.mockRejectedValueOnce(new Error('unavailable'));
  window.dispatchEvent(new Event('online'));
  await settle();
  expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(2);
  await back(1000);
  expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(3);
});

it('stops when the account is replaced, and changes nothing for the next one', async () => {
  legacy.catchUpLegacy.mockImplementation(async () => ((live = false), { marks: 1, changed: 1 }));
  await follow();
  expect(changed).not.toHaveBeenCalled();
  await back();
  live = true;
  await back();
  expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(1);
});

it('asks an account with no Daily Fret practice once', async () => {
  legacy.catchUpLegacy.mockResolvedValue(null);
  await follow();
  await back();
  expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(1);
});
