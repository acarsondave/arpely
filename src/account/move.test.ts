// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountHook } from '../app/testDom';
import type { SyncStatus } from './sync';

// Setup holds behind the first read and says when the practice didn't come across, so the state has to
// follow the move and sync's first settle.
const sdk = vi.hoisted(() => ({ listener: null as ((u: unknown) => void) | null }));
const legacy = vi.hoisted(() => ({ migrateLegacy: vi.fn(), catchUpLegacy: vi.fn() }));
const sync = vi.hoisted(() => ({ retry: null as (() => void) | null, onStatus: null as ((s: SyncStatus) => void) | null, fail: 0 }));

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/firestore', () => ({ getFirestore: () => ({}), connectFirestoreEmulator: () => {} }));
vi.mock('firebase/auth', () => ({
  initializeAuth: () => ({}),
  indexedDBLocalPersistence: {},
  browserLocalPersistence: {},
  connectAuthEmulator: () => {},
  signInWithEmailAndPassword: async () => {},
  onAuthStateChanged: (_a: unknown, cb: (u: unknown) => void) => (sdk.listener = cb),
}));
vi.mock('./sync', () => ({
  // Keeps the status callback and never resolves: each test settles the first read itself.
  startSync: ({ onStatus }: { onStatus: (s: SyncStatus) => void }) =>
    sync.fail-- > 0 ? Promise.reject(new Error('blocked')) : ((sync.onStatus = onStatus), new Promise(() => {})),
  unsynced: vi.fn(),
  onRetry: (fn: (() => void) | null) => (sync.retry = fn),
  retrySync: () => sync.retry?.(),
  setSyncStatus: () => {},
}));
vi.mock('./claim', () => ({ claimDevice: vi.fn(async () => false) }));
vi.mock('./legacySync', () => legacy);

/** Signs a fresh session module in and returns it with its first read as setup sees it. */
async function signInWatchingRead() {
  vi.resetModules();
  for (const [k, v] of Object.entries({ API_KEY: 'k', AUTH_DOMAIN: 'd', PROJECT_ID: 'p', APP_ID: 'a' })) vi.stubEnv(`VITE_FIREBASE_${k}`, v);
  const session = await import('./session');
  const read = mountHook(session.useFirstRead);
  await session.signIn('a@b.co', 'password1');
  await act(async () => sdk.listener?.({ uid: 'u1', email: 'a@b.co' }));
  return { session, read };
}
const settle = () => act(() => new Promise((r) => setTimeout(r, 50)));
const status = (s: SyncStatus) => act(() => sync.onStatus?.(s));

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.spyOn(console, 'error').mockImplementation(() => {});
  legacy.migrateLegacy.mockReset();
  legacy.catchUpLegacy.mockReset().mockResolvedValue({ marks: 0, changed: 0 });
  sync.onStatus = null;
  sync.fail = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('holds through a failed move until the first read lands, then says the practice did not come across', async () => {
  legacy.migrateLegacy.mockRejectedValue(Object.assign(new Error('denied'), { code: 'permission-denied' }));
  const { read } = await signInWatchingRead();
  await settle();
  expect(read.current()).toEqual({ held: true, waiting: false, failed: 'move', asked: false });
  await status('synced');
  expect(read.current()).toEqual({ held: false, waiting: false, failed: 'move', asked: false });
  read.unmount();
});

it('stays waiting while offline, then holds on into the first read once the move lands on reconnect', async () => {
  legacy.migrateLegacy.mockRejectedValueOnce(Object.assign(new Error('offline'), { code: 'unavailable' })).mockResolvedValue(true);
  const { read } = await signInWatchingRead();
  await settle();
  expect(read.current()).toEqual({ held: true, waiting: true, failed: null, asked: false });
  await act(async () => window.dispatchEvent(new Event('online')));
  await settle();
  expect(read.current()).toEqual({ held: true, waiting: false, failed: null, asked: false });
  expect(legacy.migrateLegacy).toHaveBeenCalledTimes(2);
  read.unmount();
});

it('holds while the first read is offline, and lets setup go once it settles', async () => {
  legacy.migrateLegacy.mockResolvedValue(false);
  const { read } = await signInWatchingRead();
  await settle();
  await status('offline');
  expect(read.current()).toEqual({ held: true, waiting: false, failed: null, asked: false });
  await status('synced');
  expect(read.current()).toEqual({ held: false, waiting: false, failed: null, asked: false });
  read.unmount();
});

it('says when sync could not start, and Retry holds again while it starts over', async () => {
  const { claimDevice } = await import('./claim');
  legacy.migrateLegacy.mockResolvedValue(false);
  vi.mocked(claimDevice).mockRejectedValueOnce(new Error('blocked'));
  const { session, read } = await signInWatchingRead();
  await settle();
  expect(read.current()).toEqual({ held: false, waiting: false, failed: 'sync', asked: false });
  await act(async () => session.retryFirstRead());
  await settle();
  expect(read.current()).toEqual({ held: true, waiting: false, failed: null, asked: true });
  expect(legacy.migrateLegacy).toHaveBeenCalledTimes(1);
  read.unmount();
});

it('takes a failed move line over when sync cannot start, and clears the sync line once a later read lands', async () => {
  legacy.migrateLegacy.mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'permission-denied' })).mockResolvedValue(false);
  sync.fail = 1;
  const { session, read } = await signInWatchingRead();
  await settle();
  expect(read.current()).toEqual({ held: false, waiting: false, failed: 'sync', asked: false });
  await act(async () => session.retryFirstRead());
  await settle();
  await status('failed');
  expect(read.current().failed).toBe('sync');
  expect(read.current().asked).toBe(false);
  await status('synced');
  expect(read.current()).toEqual({ held: false, waiting: false, failed: null, asked: false });
  read.unmount();
});

it('keeps holding when sync cannot start offline, and starts again on reconnect', async () => {
  legacy.migrateLegacy.mockResolvedValue(false);
  sync.fail = 1;
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const { read } = await signInWatchingRead();
  await settle();
  expect(read.current()).toEqual({ held: true, waiting: false, failed: null, asked: false });
  await act(async () => window.dispatchEvent(new Event('online')));
  await settle();
  expect(legacy.migrateLegacy).toHaveBeenCalledTimes(2);
  expect(read.current()).toEqual({ held: true, waiting: false, failed: null, asked: false });
  read.unmount();
});

describe('catching up on the old site after the first read', () => {
  it('runs once after the first synced, not on later ones, and rereads only when something came across', async () => {
    legacy.migrateLegacy.mockResolvedValue(false);
    legacy.catchUpLegacy.mockResolvedValue({ marks: 2, changed: 1 });
    const { read } = await signInWatchingRead();
    const reread = vi.fn();
    (await import('../store/db')).rereads.add(reread);
    await settle();
    await status('synced');
    await settle();
    await status('offline');
    await status('synced');
    await settle();
    expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(1);
    expect(reread).toHaveBeenCalledTimes(1);
    read.unmount();
  });

  it('leaves the store alone when nothing came across', async () => {
    legacy.migrateLegacy.mockResolvedValue(false);
    const { read } = await signInWatchingRead();
    const reread = vi.fn();
    (await import('../store/db')).rereads.add(reread);
    await settle();
    await status('synced');
    await settle();
    expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(1);
    expect(reread).not.toHaveBeenCalled();
    read.unmount();
  });

  it('skips a start replaced by another account before its first read', async () => {
    legacy.migrateLegacy.mockResolvedValue(false);
    const { read } = await signInWatchingRead();
    await settle();
    const first = sync.onStatus;
    await act(async () => sdk.listener?.({ uid: 'u2', email: 'c@d.co' }));
    await settle();
    await act(() => first?.('synced'));
    await settle();
    expect(legacy.catchUpLegacy).not.toHaveBeenCalled();
    await status('synced');
    await settle();
    expect(legacy.catchUpLegacy).toHaveBeenCalledTimes(1);
    expect(legacy.catchUpLegacy.mock.calls[0]?.[1]).toBe('u2');
    read.unmount();
  });
});
