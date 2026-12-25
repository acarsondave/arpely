import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({ signOut: vi.fn(async () => {}), reset: vi.fn<(a: unknown, email: string) => Promise<void>>(async () => {}), listener: null as ((u: unknown) => void) | null }));
const sync = vi.hoisted(() => ({ startSync: vi.fn(), unsynced: vi.fn() }));

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/firestore', () => ({ getFirestore: () => ({}), connectFirestoreEmulator: () => {} }));
vi.mock('firebase/auth', () => ({
  initializeAuth: () => ({}),
  indexedDBLocalPersistence: {},
  browserLocalPersistence: {},
  connectAuthEmulator: () => {},
  signInWithEmailAndPassword: async () => {},
  signOut: sdk.signOut,
  sendPasswordResetEmail: sdk.reset,
  onAuthStateChanged: (_a: unknown, cb: (u: unknown) => void) => (sdk.listener = cb),
}));
vi.mock('./sync', () => ({ startSync: sync.startSync, unsynced: sync.unsynced, onRetry: () => {}, setSyncStatus: () => {} }));
vi.mock('./legacySync', () => ({ migrateLegacy: async () => false, catchUpLegacy: async () => ({ marks: 0, changed: 0 }) }));

/** A fresh session module, signed in as u1 through its own API, whose sync failed to start. */
async function signedIn() {
  vi.resetModules();
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'k');
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'd');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'p');
  vi.stubEnv('VITE_FIREBASE_APP_ID', 'a');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const session = await import('./session');
  await session.signIn('a@b.co', 'password1');
  sdk.listener?.({ uid: 'u1', email: 'a@b.co' });
  return session;
}

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  sdk.signOut.mockClear();
  sync.startSync.mockReset().mockRejectedValue(new Error('offline'));
  sync.unsynced.mockReset();
});

describe('signing out with no sync running', () => {
  it('stays signed in when this device holds practice that never uploaded', async () => {
    sync.unsynced.mockResolvedValue(true);
    const { signOut } = await signedIn();
    await expect(signOut()).rejects.toMatchObject({ failure: 'unsynced' });
    expect(sdk.signOut).not.toHaveBeenCalled();
  });

  it('signs out when there is nothing waiting', async () => {
    sync.unsynced.mockResolvedValue(false);
    const { signOut } = await signedIn();
    await signOut();
    expect(sdk.signOut).toHaveBeenCalledTimes(1);
  });

  it('stays signed in when the store fails while checking', async () => {
    sync.unsynced.mockRejectedValue(new Error('storage closed'));
    const { signOut } = await signedIn();
    await expect(signOut()).rejects.toMatchObject({ cause: expect.objectContaining({ message: 'storage closed' }) });
    expect(sdk.signOut).not.toHaveBeenCalled();
  });
});

describe('resetting a forgotten password', () => {
  it('sends the link, and answers the same for an address with no account', async () => {
    const { resetPassword } = await signedIn();
    await resetPassword(' a@b.co ');
    expect(sdk.reset).toHaveBeenLastCalledWith(expect.anything(), 'a@b.co');
    sdk.reset.mockRejectedValueOnce({ code: 'auth/user-not-found' });
    await expect(resetPassword('no@b.co')).resolves.toBeUndefined();
  });

  it('says why when nothing was sent', async () => {
    const { resetPassword } = await signedIn();
    sdk.reset.mockRejectedValueOnce({ code: 'auth/too-many-requests' });
    await expect(resetPassword('a@b.co')).rejects.toMatchObject({ failure: 'busy' });
    sdk.reset.mockClear();
    await expect(resetPassword('nope')).rejects.toMatchObject({ failure: 'email' });
    expect(sdk.reset).not.toHaveBeenCalled();
  });
});
