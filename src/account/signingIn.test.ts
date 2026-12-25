import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({ signIn: vi.fn(async () => {}), listener: null as ((u: unknown) => void) | null }));
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/firestore', () => ({ getFirestore: () => ({}) }));
vi.mock('firebase/auth', () => ({
  initializeAuth: () => ({}),
  indexedDBLocalPersistence: {},
  browserLocalPersistence: {},
  signInWithEmailAndPassword: sdk.signIn,
  onAuthStateChanged: (_a: unknown, cb: (u: unknown) => void) => (sdk.listener = cb),
}));
vi.mock('./sync', () => ({ startSync: async () => ({ stop: () => {} }), onRetry: () => {}, setSyncStatus: () => {} }));
vi.mock('./legacySync', () => ({ migrateLegacy: async () => false, catchUpLegacy: async () => ({ marks: 0, changed: 0 }) }));

beforeEach(() => {
  vi.resetModules();
  sdk.signIn.mockClear();
  vi.stubGlobal('indexedDB', new IDBFactory());
  for (const key of ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID']) vi.stubEnv(`VITE_FIREBASE_${key}`, 'x');
});

describe('a sign-in on its way', () => {
  it('is pending until Firebase reports the user, not when it first reports nobody', async () => {
    const { signIn } = await import('./session');
    const { signingIn } = await import('./signingIn');
    expect(signingIn()).toBe(false);
    const asked = signIn('a@b.co', 'password1');
    expect(signingIn()).toBe(true);
    await asked;
    sdk.listener?.(null);
    expect(signingIn()).toBe(true);
    sdk.listener?.({ uid: 'u1', email: 'a@b.co' });
    expect(signingIn()).toBe(false);
  });

  it.each([[0, 1], [1, 0]])('is over when both of two tries have failed, whichever fails first (%i, then %i)', async (first, second) => {
    const { signIn } = await import('./session');
    const { signingIn } = await import('./signingIn');
    const fail: ((e: unknown) => void)[] = [];
    const hang = () => new Promise<void>((_, no) => void fail.push(no));
    sdk.signIn.mockImplementationOnce(hang).mockImplementationOnce(hang);
    const tries = [signIn('a@b.co', 'password1'), signIn('a@b.co', 'password2')];
    await vi.waitFor(() => expect(fail).toHaveLength(2));
    fail[first]?.({ code: 'auth/network-request-failed' });
    await expect(tries[first]).rejects.toMatchObject({ failure: 'offline' });
    expect(signingIn()).toBe(true);
    fail[second]?.({ code: 'auth/wrong-password' });
    await expect(tries[second]).rejects.toMatchObject({ failure: 'wrong' });
    expect(signingIn()).toBe(false);
  });

  it('is over for every try once a user is reported, and a leftover one failing later changes nothing', async () => {
    const { signIn } = await import('./session');
    const { signingIn } = await import('./signingIn');
    let fail: (e: unknown) => void = () => {};
    sdk.signIn.mockImplementationOnce(() => new Promise<void>((_, no) => void (fail = no)));
    const left = signIn('a@b.co', 'password1');
    await vi.waitFor(() => expect(sdk.signIn).toHaveBeenCalled());
    await signIn('a@b.co', 'password2');
    expect(signingIn()).toBe(true);
    sdk.listener?.({ uid: 'u1', email: 'a@b.co' });
    expect(signingIn()).toBe(false);
    fail({ code: 'auth/network-request-failed' });
    await expect(left).rejects.toMatchObject({ failure: 'offline' });
    expect(signingIn()).toBe(false);
  });
});

it('opens signed out where reading storage throws', async () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => { throw new DOMException('denied', 'SecurityError'); } });
  try {
    await expect(import('./session')).resolves.toBeDefined();
    await expect(import('../app/installState')).resolves.toBeDefined();
    vi.stubGlobal('location', { pathname: '/settings' });
    expect((await import('../app/firstVisit')).installWanted()).toBe(false);
  } finally {
    vi.unstubAllGlobals();
    if (real) Object.defineProperty(globalThis, 'localStorage', real);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
