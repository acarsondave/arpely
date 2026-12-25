import { beforeEach, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('../store/prefs', () => ({ getPref: () => Promise.resolve(stored.value), setPref: () => Promise.resolve() }));

beforeEach(() => vi.resetModules());

it.each([
  [undefined, 'acoustic'],
  ['nylon', 'nylon'],
  ['electric', 'electric'],
  ['Yamaha FG800', 'acoustic'],
])('reads a stored %s as %s', async (value, kind) => {
  stored.value = value;
  const { guitarKind } = await import('./guitar');
  expect(await guitarKind.ready()).toBe(kind);
});
