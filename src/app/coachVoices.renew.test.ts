// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

vi.mock('../audio/coachVoices.json', () => ({
  default: { default: 'v2', voices: { v2: { dir: 'v2.a', bytes: 10, files: 2, preview: 'p-0' }, v8: { dir: 'v8.b', bytes: 10, files: 2, preview: 'p-0' } } },
}));
const prefs = new Map<string, unknown>([['coachVoiceId', 'v8']]);
vi.mock('../store/prefs', () => ({ getPref: (k: string) => Promise.resolve(prefs.get(k)), setPref: (k: string, v: unknown) => (prefs.set(k, v), Promise.resolve()) }));

/** Cache Storage in memory. */
const store = new Map<string, Map<string, Response>>();
const open = (name: string) => {
  if (!store.has(name)) store.set(name, new Map());
  const c = store.get(name) as Map<string, Response>;
  return Promise.resolve({ match: (u: string) => Promise.resolve(c.get(u)), put: (u: string, r: Response) => (c.set(u, r), Promise.resolve()) });
};
vi.stubGlobal('caches', {
  keys: () => Promise.resolve([...store.keys()]),
  has: (n: string) => Promise.resolve(store.has(n)),
  open,
  delete: (n: string) => Promise.resolve(store.delete(n)),
});
/** Web Locks in memory: each "tab" is a module instance, and its shared claims last until `closeTabs`. */
const claims = new Map<string, number>();
const closeTabs = () => claims.clear();
Object.defineProperty(navigator, 'locks', {
  configurable: true,
  value: {
    request: async (name: string, opts: { mode?: string; ifAvailable?: boolean }, fn: (lock: object | null) => unknown) => {
      if (opts.mode === 'shared') claims.set(name, (claims.get(name) ?? 0) + 1);
      return fn(opts.mode === 'shared' || !claims.has(name) ? {} : null);
    },
  },
});
vi.stubGlobal('fetch', (url: string) => Promise.resolve(new Response(url.endsWith('manifest.json') ? '{"lines":{"p":[[0,900],[1,900],[2,900],[3,900],[4,900],[5,900],[6,900],[7,900]]}}' : 'x')));

describe('a saved voice published again', () => {
  /** A device that saved Ivy under an older folder, at the launch after the new one shipped. */
  const launch = async () => {
    vi.resetModules();
    store.clear();
    closeTabs();
    prefs.set('coachVoiceId', 'v8');
    store.set('coach-v8.old', new Map([['/coach/v8.old/saved', new Response(null)]]));
    store.set('coach-v8.half', new Map([['/coach/v8.half/p-0.m4a', new Response('x')]]));
    const fresh = await import('./coachVoices');
    await vi.waitFor(() => expect(fresh.activeVoice()?.dir).toBe('v8.old'));
    return fresh;
  };

  it('plays the old copy until the next launch, by when the new one is saved', async () => {
    const first = await launch();
    await vi.waitFor(() => expect(store.get('coach-v8.b')?.has('/coach/v8.b/saved')).toBe(true));
    expect(first.activeVoice()?.dir).toBe('v8.old'); // Never swapped under a running session.
    expect(store.has('coach-v8.half')).toBe(false);
    closeTabs();
    vi.resetModules();
    const second = await import('./coachVoices');
    await vi.waitFor(() => expect(second.activeVoice()?.dir).toBe('v8.b'));
    await vi.waitFor(() => expect([...store.keys()]).toEqual(['coach-v8.b']));
  });

  it('keeps the old copy when the new one won’t download', async () => {
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 500 })));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const voices = await launch();
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(voices.activeVoice()?.dir).toBe('v8.old');
    expect(store.has('coach-v8.old')).toBe(true);
    warn.mockRestore();
    vi.stubGlobal('fetch', real);
  });

  it('waits on Data Saver, and samples the old copy offline', async () => {
    const asked = vi.spyOn(globalThis, 'fetch');
    const online = vi.spyOn(navigator, 'onLine', 'get');
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
    const voices = await launch();
    await new Promise((r) => setTimeout(r, 20));
    expect(asked).not.toHaveBeenCalled();
    const ivy = voices.VOICES.find((v) => v.id === 'v8') as (typeof voices.VOICES)[number];
    online.mockReturnValue(true);
    expect(voices.sampleDir(ivy)).toBe('v8.b');
    online.mockReturnValue(false);
    expect(voices.sampleDir(ivy)).toBe('v8.old');
    Reflect.deleteProperty(navigator, 'connection');
    online.mockRestore();
    asked.mockRestore();
  });

  it('leaves the old copy for a tab still playing from it, and removing the voice takes both', async () => {
    const first = await launch();
    await vi.waitFor(() => expect(store.get('coach-v8.b')?.has('/coach/v8.b/saved')).toBe(true));
    vi.resetModules();
    const second = await import('./coachVoices');
    await vi.waitFor(() => expect(second.activeVoice()?.dir).toBe('v8.b'));
    await new Promise((r) => setTimeout(r, 20));
    expect(first.activeVoice()?.dir).toBe('v8.old');
    expect(store.has('coach-v8.old')).toBe(true);
    await second.removeVoice('v8');
    expect(store.size).toBe(0);
  });

  it('tries a copy the phone has no room for once, not at every launch', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const roomy = globalThis.caches;
    vi.stubGlobal('caches', {
      ...roomy,
      open: async (name: string) => {
        const c = await open(name);
        const put = (u: string, r: Response) => (u.endsWith('.m4a') ? Promise.reject(new DOMException('', 'QuotaExceededError')) : c.put(u, r));
        return { ...c, put };
      },
    });
    await launch();
    await vi.waitFor(() => expect(store.get('coach-v8.old')?.has('/coach/v8.b/full')).toBe(true));
    expect(store.has('coach-v8.b')).toBe(false);
    closeTabs();
    vi.resetModules();
    const asked = vi.spyOn(globalThis, 'fetch');
    const second = await import('./coachVoices');
    await vi.waitFor(() => expect(second.activeVoice()?.dir).toBe('v8.old'));
    await new Promise((r) => setTimeout(r, 20));
    expect(asked).not.toHaveBeenCalled();
    asked.mockRestore();
    warn.mockRestore();
    vi.stubGlobal('caches', roomy);
  });

  it('removes both copies, and stops fetching the new one', async () => {
    const real = globalThis.fetch;
    let answer: () => void = () => undefined;
    const wait = new Promise<void>((r) => (answer = r));
    const asked = vi.fn(async (url: string) => (url.endsWith('.m4a') && (await wait), real(url)));
    vi.stubGlobal('fetch', asked);
    const voices = await launch();
    // The line list, then the first clip of each of the four workers; four more clips are still to come.
    await vi.waitFor(() => expect(asked.mock.calls.length).toBeGreaterThanOrEqual(4));
    const before = asked.mock.calls.length;
    await voices.removeVoice('v8');
    answer();
    await new Promise((r) => setTimeout(r, 20));
    expect(asked.mock.calls.length).toBeLessThanOrEqual(before + 1);
    expect(store.size).toBe(0);
    expect(voices.activeVoice()?.dir).toBe('v2.a');
    vi.stubGlobal('fetch', real);
  });
});
