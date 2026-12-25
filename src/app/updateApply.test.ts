// @vitest-environment happy-dom
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

// Each test needs a fresh module, but the cold transform happens here, off the tests' clocks.
beforeAll(() => import('./update').then(() => vi.resetModules()), 120_000);

afterEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  history.replaceState(null, '', '/');
});

/** A production page whose registration runs `active`, with a new version waiting. Returns the waiting worker. */
function pageWith(active: object | null, controller: object) {
  vi.stubEnv('PROD', true);
  // The hourly poll registered on the way would outlive the test.
  vi.useFakeTimers({ toFake: ['setInterval'] });
  const worker = { state: 'installed', postMessage: vi.fn(), addEventListener: () => {} };
  const reg = { waiting: worker, active, addEventListener: () => {}, update: () => Promise.resolve() };
  const value = { controller, register: () => Promise.resolve(reg), getRegistrations: () => Promise.resolve([]), addEventListener: () => {} };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value });
  return worker;
}

it('a tap on Update during the ask to other tabs applies once, not again when the ask ends', async () => {
  history.replaceState(null, '', '/');
  const active = {};
  const worker = pageWith(active, active);
  // Another tab that hears the ask but never answers, so the ask runs its full wait.
  const other = new BroadcastChannel('arpely.update');
  // The module opens its own channel and listens on window and document for good; all of it closes with the test.
  const Channel = globalThis.BroadcastChannel;
  const opened: BroadcastChannel[] = [];
  vi.stubGlobal(
    'BroadcastChannel',
    class extends Channel {
      constructor(name: string) {
        super(name);
        opened.push(this);
      }
    },
  );
  const onWindow = vi.spyOn(window, 'addEventListener');
  const onDocument = vi.spyOn(document, 'addEventListener');
  try {
    const asked = new Promise<void>((heard) => other.addEventListener('message', (e) => e.data === 'quiet?' && heard()));
    const { registerServiceWorker, applyUpdate, ASK_MS } = await import('./update');
    registerServiceWorker();
    await asked;
    applyUpdate();
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, ASK_MS + 100));
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
  } finally {
    other.close();
    opened.forEach((c) => c.close());
    for (const [type, fn, opts] of onWindow.mock.calls) window.removeEventListener(type, fn, opts);
    for (const [type, fn, opts] of onDocument.mock.calls) document.removeEventListener(type, fn, opts);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

it('the first launch after the move to / is not an update, though the old /app worker runs the page', async () => {
  const worker = pageWith(null, {});
  // On a quiet Today a waiting update asks the other tabs before applying; the root install must not.
  const other = new BroadcastChannel('arpely.update');
  const asks: unknown[] = [];
  other.addEventListener('message', (e) => asks.push(e.data));
  try {
    const { registerServiceWorker, ASK_MS } = await import('./update');
    registerServiceWorker();
    await new Promise((r) => setTimeout(r, ASK_MS + 100));
    expect([asks, worker.postMessage.mock.calls]).toEqual([[], []]);
  } finally {
    other.close();
    vi.useRealTimers();
  }
});
