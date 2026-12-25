/* The signed-in account: email and password on Firebase Auth (docs/DECISIONS.md).
   The SDK is large, so it is imported only when someone signs in, creates an account, or was signed in
   last time. Everything else in the app keeps working on IndexedDB without it. */
import { useSyncExternalStore } from 'react';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { rereads } from '../store/db';
import { library } from '../store/library';
import { appDb } from '../store/prefs';
import { followLegacy } from './legacyFollow';
import { migrateLegacy } from './legacySync';
import { claimDevice } from './claim';
import { AccountError, failureOf } from './failure';
import { arrived, arriving } from './signingIn';
import { onRetry, retrySync, setSyncStatus, startSync, unsynced, type Sync, type SyncStatus } from './sync';

export type AccountState =
  /** Saved on this device only. */
  | { status: 'signedout' }
  | { status: 'signedin'; email: string; uid: string };

export const MIN_PASSWORD = 8;

/** The web app's Firebase config, from the build's env. Absent, accounts are off. */
const env = import.meta.env;
const CONFIG = env.VITE_FIREBASE_API_KEY
  ? {
      apiKey: env.VITE_FIREBASE_API_KEY as string,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string,
      projectId: env.VITE_FIREBASE_PROJECT_ID as string,
      appId: env.VITE_FIREBASE_APP_ID as string,
    }
  : null;
/** Local development and tests point at the emulators: Auth at e.g. http://127.0.0.1:9099, Firestore at 127.0.0.1:8080. */
const EMULATOR = env.VITE_FIREBASE_AUTH_EMULATOR as string | undefined;
const FIRESTORE_EMULATOR = env.VITE_FIRESTORE_EMULATOR as string | undefined;

/** The last account seen, so a signed-in person sees it on the first frame, before the SDK has loaded. */
const KEY = 'arpely.account';
function remembered(): AccountState {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as { email?: unknown; uid?: unknown }) : null;
    if (v && typeof v.email === 'string' && typeof v.uid === 'string') return { status: 'signedin', email: v.email, uid: v.uid };
  } catch {
    // Blocked or corrupt storage: show signed out. After corruption, signing in again brings the account back.
  }
  return { status: 'signedout' };
}
function remember(s: AccountState) {
  try {
    if (s.status === 'signedin') localStorage.setItem(KEY, JSON.stringify({ email: s.email, uid: s.uid }));
    else localStorage.removeItem(KEY);
  } catch {
    // The session itself lives in Firebase's own storage; this copy only saves a flash on launch.
  }
}

let state: AccountState = remembered();
const listeners = new Set<() => void>();
function set(next: AccountState) {
  if (next.status === state.status && (next.status === 'signedout' || (state.status === 'signedin' && next.uid === state.uid && next.email === state.email))) return;
  state = next;
  remember(next);
  listeners.forEach((l) => l());
}

let auth: Promise<Auth> | null = null;
/** The running sync for the signed-in account, once it has started. */
let sync: Promise<Sync> | null = null;
/** Loads the SDK once and follows its session from then on. */
function loadAuth(): Promise<Auth> {
  if (!CONFIG) return Promise.reject(new AccountError('off'));
  auth ??= (async () => {
    const [{ initializeApp }, a, f] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
    const app = initializeApp(CONFIG);
    const instance = a.initializeAuth(app, { persistence: [a.indexedDBLocalPersistence, a.browserLocalPersistence] });
    if (EMULATOR) a.connectAuthEmulator(instance, EMULATOR, { disableWarnings: true });
    const fs = f.getFirestore(app);
    if (FIRESTORE_EMULATOR) {
      const [host, port] = FIRESTORE_EMULATOR.split(':');
      f.connectFirestoreEmulator(fs, host ?? '', Number(port));
    }
    a.onAuthStateChanged(instance, (u) => {
      // A start that failed has already said so below.
      void sync?.then((s) => s.stop(), () => {});
      sync = null;
      onRetry(null);
      setRead(IDLE);
      if (u) {
        const begin = () => {
          setSyncStatus('syncing');
          setRead({ held: true, waiting: false, failed: null });
          const started: Promise<Sync> = appDb()
            .then((d) => claimDevice(d, u.uid))
            .then((cleared) => cleared && reread())
            .then((): Promise<void> => moveLegacy(fs, u.uid, () => sync === started))
            .then(() => startSync({ fs, uid: u.uid, db: appDb, onApplied: reread, onStatus: catchingUp }));
          // Once this device holds the account's records, practice from the old site since last time comes across.
          let caught = false;
          const catchingUp = (s: SyncStatus) => {
            settled(s);
            if (s !== 'synced' || caught || sync !== started) return;
            caught = true;
            followLegacy(fs, u.uid, appDb, () => sync === started, reread);
          };
          sync = started;
          started.catch((err: unknown) => {
            // A start replaced by a sign-out or a newer start has nothing to report.
            if (sync !== started) return;
            console.error('Account sync: could not start', err);
            onRetry(begin);
            // Offline, nothing was read: keep holding and start again on reconnect. Online, setup says so, with Retry,
            // over a failed move's line too, since that line has no Retry.
            if (navigator.onLine === false) {
              settled('offline');
              return window.addEventListener('online', () => sync === started && begin(), { once: true });
            }
            setSyncStatus('failed');
            setRead({ held: false, waiting: false, failed: 'sync' });
          });
        };
        begin();
      }
      set(u ? { status: 'signedin', email: u.email ?? '', uid: u.uid } : { status: 'signedout' });
      // The SDK's first report, on loading, can be nobody while the sign-in is still on its way.
      if (u) arrived();
    });
    return instance;
  })();
  // A failed load (offline on first use) is retried on the next try, not cached.
  auth.catch(() => {
    auth = null;
  });
  return auth;
}

/** Wraps an SDK call so every failure reaches the form as an AccountError. */
async function attempt(run: (a: Auth, sdk: typeof import('firebase/auth')) => Promise<unknown>) {
  try {
    const a = await loadAuth();
    await run(a, await import('firebase/auth'));
  } catch (err) {
    throw err instanceof AccountError ? err : new AccountError(failureOf(err), err);
  }
}

/** Records changed under the screens' caches (sync, an import): every cache reads again. */
export function reread() {
  void library.load();
  rereads.forEach((r) => r());
}

export function signIn(email: string, password: string) {
  return arriving(attempt((a, sdk) => sdk.signInWithEmailAndPassword(a, email.trim(), password)));
}

export function createAccount(email: string, password: string) {
  if (password.length < MIN_PASSWORD) return Promise.reject(new AccountError('weak'));
  return arriving(attempt((a, sdk) => sdk.createUserWithEmailAndPassword(a, email.trim(), password)));
}

/**
 * Emails a link to set a new password. An address with no account succeeds too, so the form never says
 * who has one (a project with email enumeration protection on already answers this way).
 */
export function resetPassword(email: string) {
  if (!/^\S+@\S+$/.test(email.trim())) return Promise.reject(new AccountError('email'));
  return attempt((a, sdk) =>
    sdk.sendPasswordResetEmail(a, email.trim()).catch((err: unknown) => {
      if ((err as { code?: unknown } | null)?.code !== 'auth/user-not-found') throw err;
    }),
  );
}

export function signOut() {
  // A session remembered by a build without accounts has no SDK to end it; forgetting it is all there is.
  if (!CONFIG) return Promise.resolve(set({ status: 'signedout' }));
  return attempt(async (a, sdk) => {
    // Signed out, the account refuses this device's uploads: send what's waiting first, or stay signed in.
    if (read.waiting) throw new AccountError('unsynced');
    const running = await sync?.catch(() => null);
    if (running) await running.flush().catch((err: unknown) => Promise.reject(new AccountError('unsynced', err)));
    // No sync running (it failed to start): only a device with nothing new can leave.
    else if (state.status === 'signedin' && (await unsynced(await appDb(), state.uid))) throw new AccountError('unsynced');
    await sdk.signOut(a);
  });
}

/**
 * Brings a Daily Fret account's practice across before sync starts. Offline or on a passing server
 * error, it waits for the connection (or 30 s) and tries again, so a new device never skips the move by
 * starting sync first; after five online failures, or any other error, it logs and lets sync go ahead (the
 * old document stays as it was). Throws once this start is no longer current (signed out or restarted).
 */
async function moveLegacy(fs: Firestore, uid: string, current: () => boolean) {
  // A replaced start must not touch the newer start's move.
  const mark = (patch: Partial<FirstRead>) => void (current() && setRead(patch));
  for (let tries = 0; current(); ) {
    try {
      if (await migrateLegacy(fs, uid, appDb)) reread();
      return mark({ waiting: false });
    } catch (err) {
      const code = typeof err === 'object' && err && 'code' in err ? String(err.code) : '';
      const offline = code === 'unavailable' || !navigator.onLine;
      if (!offline && (!PASSING.has(code) || ++tries > 5)) {
        console.error('Account: could not bring Daily Fret practice across', err);
        return mark({ waiting: false, failed: 'move' });
      }
      setSyncStatus('offline');
      // Stays waiting through the retry, so setup's hold doesn't drop and come back each time.
      mark({ waiting: true });
      await new Promise<void>((ok) => {
        const done = () => {
          clearTimeout(timer);
          removeEventListener('online', done);
          ok();
        };
        const timer = setTimeout(done, 30_000);
        addEventListener('online', done);
      });
      if (current()) setSyncStatus('syncing');
    }
  }
  throw new Error('Account sync: start replaced');
}
const PASSING = new Set(['deadline-exceeded', 'aborted', 'resource-exhausted', 'internal']);
/**
 * The first read after a sign-in or launch, which setup waits behind. `held` until sync first settles
 * online: offline nothing has been read, so it holds on. `waiting`: the move to bring Daily Fret practice across is
 * waiting for the connection, so sync hasn't started and nothing here is uploaded yet. `failed`: setup is back without
 * the practice because the move gave up (`move`) or sync couldn't read the account (`sync`), and setup says which.
 * Only `sync` has a Retry: once a move gives up, sync matches this device's records in its place, so a second move
 * would find them and stop. `asked`: this hold is that Retry's, which someone tapped, so it shows without its wait.
 */
type FirstRead = { held: boolean; waiting: boolean; failed: 'move' | 'sync' | null; asked: boolean };
const IDLE: FirstRead = { held: false, waiting: false, failed: null, asked: false };
let read = IDLE;
const readListeners = new Set<() => void>();
function setRead(patch: Partial<FirstRead>) {
  const next = { ...read, ...patch };
  // However a hold ends, the next one wasn't asked for until a Retry says so.
  if (!next.held) next.asked = false;
  if (next.held === read.held && next.waiting === read.waiting && next.failed === read.failed && next.asked === read.asked) return;
  read = next;
  readListeners.forEach((l) => l());
}
/** Sync's status, which also ends the first read's hold once it settles online. A failed move keeps its own line. */
function settled(s: SyncStatus) {
  setSyncStatus(s);
  if (read.held && s !== 'syncing' && s !== 'offline') setRead({ held: false, failed: s === 'failed' ? (read.failed ?? 'sync') : read.failed });
  // Running sync relistens by itself after a failure, so its line goes once a read lands.
  else if (s === 'synced' && read.failed === 'sync') setRead({ failed: null });
}
/** Setup's Retry after sync couldn't read the account: hold again while it tries now. */
export function retryFirstRead() {
  setRead({ held: true, failed: null, asked: true });
  retrySync();
}
export function useFirstRead(): FirstRead {
  return useSyncExternalStore(
    (l) => {
      readListeners.add(l);
      return () => readListeners.delete(l);
    },
    () => read,
  );
}

/** Someone signed in last time: load the SDK so it confirms the session or ends it. */
export function resumeAccount() {
  if (state.status !== 'signedin') return;
  // A session remembered by a build that had accounts, opened in one that doesn't: say it isn't syncing.
  if (!CONFIG) return setSyncStatus('failed');
  loadAuth().catch((err: unknown) => {
    // Offline at launch, most often: the session stays, the practice stays local, and the status says so.
    console.error('Account: could not resume the session', err);
    setSyncStatus('failed');
  });
}

export function useAccount(): AccountState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
