import { afterEach, expect, it, vi } from 'vitest';
import { deviceOwned, setDeviceOwner } from './deviceOwner';

afterEach(() => vi.unstubAllGlobals());

it('is owned once an account claims it, and when storage is blocked', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  expect(deviceOwned()).toBe(false);
  setDeviceOwner('u1');
  expect(deviceOwned()).toBe(true);
  vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
  expect(deviceOwned()).toBe(true);
});
