// @vitest-environment happy-dom
import { act } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { RouteId } from './router';
import { CrashBoundary } from './Crash';
import { mount, mountHook } from './testDom';

const today = vi.fn();
const songs = vi.fn();
vi.mock('./pages', () => ({ PAGES: { today: () => today(), songs: () => songs() } }));

const page = (text: string) => () => Promise.resolve(() => ({ body: text }));
let mod: typeof import('./screens');

beforeEach(async () => {
  vi.resetModules();
  vi.restoreAllMocks();
  today.mockReset().mockImplementation(page('Today'));
  songs.mockReset().mockImplementation(page('Songs'));
  mod = await import('./screens');
});

function open(first: RouteId) {
  let id = first;
  const hook = mountHook(() => {
    const { body } = mod.useScreen(id)('');
    return typeof body === 'string' ? body : 'waiting';
  });
  return { ...hook, go: (next: RouteId) => { id = next; hook.rerender(); } };
}

it('waits for the first screen, then opens a fetched one with no wait between', async () => {
  const app = open('today');
  expect(app.current()).toBe('waiting');
  await act(() => mod.loadScreen('today'));
  expect(app.current()).toBe('Today');
  await act(() => mod.loadScreen('songs'));
  app.go('songs');
  expect(app.current()).toBe('Songs');
  expect(songs).toHaveBeenCalledTimes(1);
  app.unmount();
});

it('shows only the screen now open when an earlier one lands late', async () => {
  let land: (of: unknown) => void = () => {};
  today.mockImplementation(() => new Promise((done) => (land = done)));
  const app = open('today');
  app.go('songs');
  await act(async () => land(() => ({ body: 'Today' })));
  await act(() => mod.loadScreen('songs'));
  expect(app.current()).toBe('Songs');
  app.unmount();
});

it('keeps a failed background fetch quiet and asks again on a visit', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  songs.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'));
  await mod.loadRest();
  expect(warn).toHaveBeenCalledTimes(1);
  await mod.loadScreen('songs');
  expect(songs).toHaveBeenCalledTimes(3);
});

// Safari answers the first import() after a reload with the failure from before it.
it('asks a second time before giving up on a screen', async () => {
  songs.mockRejectedValueOnce(new Error('kept from before the reload'));
  await mod.loadScreen('songs');
  expect(songs).toHaveBeenCalledTimes(2);
});

it('shows the crash screen when the open screen can’t be loaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  songs.mockRejectedValue(new Error('offline'));
  const Screen = () => <>{mod.useScreen('songs')('').body}</>;
  const app = mount(<CrashBoundary><Screen /></CrashBoundary>);
  await act(() => mod.loadScreen('songs').catch(() => {}));
  expect(app.el.textContent).toContain('Try to continue');
  app.unmount();
});
