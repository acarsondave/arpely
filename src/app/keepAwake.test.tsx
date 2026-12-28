// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useKeepAwake } from './keepAwake';

type Lock = { released: boolean; release: () => Promise<void> };
let locks: Lock[] = [];
let refuse = false;
/** Set to hold every request open until it is called. */
let grant: (() => void) | null = null;
let slow = false;
let root: Root;
const held = () => locks.filter((l) => !l.released).length;

function Playing({ on = true, sign, minutes }: { on?: boolean; sign?: unknown; minutes?: number }) {
  useKeepAwake(on, sign, minutes);
  return null;
}
const show = (props: Parameters<typeof Playing>[0]) => act(async () => root.render(<Playing {...props} />));
const wait = (minutes: number) => act(async () => void (await vi.advanceTimersByTimeAsync(minutes * 60_000)));
const seen = (state: string) => Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });

beforeEach(() => {
  vi.useFakeTimers();
  locks = [];
  refuse = false;
  slow = false;
  grant = null;
  seen('visible');
  const request = async () => {
    if (refuse) throw new DOMException('Not now', 'NotAllowedError');
    if (slow) await new Promise<void>((go) => (grant = go));
    const lock: Lock = { released: false, release: async () => void (lock.released = true) };
    locks.push(lock);
    return lock;
  };
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
  root = createRoot(document.createElement('div'));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'wakeLock');
});

test('the screen is held on while playing and let go when it ends', async () => {
  await show({});
  expect(held()).toBe(1);
  await show({ on: false });
  expect(held()).toBe(0);
});

test('a sign of playing renews the same hold; without one the phone may sleep, and a touch holds it again', async () => {
  await show({ sign: 1 });
  await wait(15);
  await show({ sign: 2 });
  await wait(15);
  expect(held()).toBe(1);
  expect(locks).toHaveLength(1);
  await wait(6);
  expect(held()).toBe(0);
  await act(async () => void window.dispatchEvent(new Event('click')));
  expect(held()).toBe(1);
});

test('a long task may pass without a touch', async () => {
  await show({ minutes: 35 });
  await wait(34);
  expect(held()).toBe(1);
  await wait(2);
  expect(held()).toBe(0);
});

test('a hold the browser dropped while the page was hidden comes back with the page', async () => {
  await show({});
  const first = locks[0] as Lock;
  seen('hidden');
  first.released = true;
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  expect(held()).toBe(0);
  seen('visible');
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  expect(held()).toBe(1);
});

test('a refusal is asked again at the next tap', async () => {
  refuse = true;
  await show({});
  expect(held()).toBe(0);
  refuse = false;
  await act(async () => void window.dispatchEvent(new Event('click')));
  expect(held()).toBe(1);
});

test('a hold granted after leaving is let go at once', async () => {
  slow = true;
  await show({});
  await show({ on: false });
  await act(async () => grant?.());
  expect(locks).toHaveLength(1);
  expect(held()).toBe(0);
});
