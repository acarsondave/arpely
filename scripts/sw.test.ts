/// <reference types="vite/client" />
import { createContext, runInContext } from 'node:vm';
import { transformWithOxc } from 'vite';
import { beforeEach, describe, expect, it } from 'vitest';
import source from '../src/sw/sw.ts?raw';
import { FILE_PATH } from '../src/app/paths.ts';

const ORIGIN = 'https://preview.example';
// `new Request` refuses mode 'navigate', so a page load is a plain object with the fields the worker reads.
const navigates = (path: string) => !path.includes('.');
const pathOf = (req: Request | string) => new URL(typeof req === 'string' ? req : req.url, ORIGIN).pathname;

/** CacheStorage over plain maps. A cached file's body names the cache it came from. */
class FakeCaches {
  readonly stores = new Map<string, Map<string, string>>();
  keys = async () => [...this.stores.keys()];
  has = async (name: string) => this.stores.has(name);
  delete = async (name: string) => this.stores.delete(name);
  open = async (name: string) => {
    const store = this.stores.get(name) ?? new Map<string, string>();
    this.stores.set(name, store);
    return {
      addAll: async (reqs: (Request | string)[]) => reqs.forEach((r) => (fetched.push(pathOf(r)), store.set(pathOf(r), name))),
      put: async (req: Request | string) => {
        if (full.has(pathOf(req))) throw new DOMException('full', 'QuotaExceededError');
        store.set(pathOf(req), name);
      },
      delete: async (req: Request | string) => store.delete(pathOf(req)),
      keys: async () => [...store.keys()].map((path) => new Request(ORIGIN + path)),
    };
  };
  match = async (req: Request | string, opts: { cacheName?: string } = {}) => {
    for (const name of opts.cacheName ? [opts.cacheName] : this.stores.keys()) {
      const body = this.stores.get(name)?.get(pathOf(req));
      if (body !== undefined) return new Response(body);
    }
    return undefined;
  };
}

let caches: FakeCaches;
let offline = false;
/** Paths the worker fetched, in order. */
let fetched: string[];
/** Paths the browser refuses to save, as on a full disk. */
let full: Set<string>;
/** Paths the server answers with 404. */
let gone: Set<string>;
/** The newer worker the browser is installing or holding back, if any. */
let registration: { installing: object | null; waiting: object | null };
beforeEach(() => {
  caches = new FakeCaches();
  offline = false;
  fetched = [];
  full = new Set();
  gone = new Set();
  registration = { installing: null, waiting: null };
});

/** The worker's Request, resolving relative addresses against the site as a real worker does. */
class SiteRequest extends Request {
  constructor(url: string | Request, init?: RequestInit) {
    super(typeof url === 'string' ? new URL(url, ORIGIN) : url, init);
  }
}

/** One deploy's worker, built the way vite.config.ts builds it, with its event handlers. */
async function deploy(version: string, art = 'a1b2c3d4', more: [string, number, number][] = []) {
  const { code } = await transformWithOxc(source, 'sw.ts');
  const files = [['/', 6, 0], ['/app/theme-boot.js', 4, 0], [`/assets/app-${version}.js`, 3, 0], [`/assets/note-${art}.webm`, 100, 1], [`/assets/note-${art}.mp3`, 120, 1], ['/assets/art-e5f6a7b8.webp', 50, 1], ...more];
  const built = code.replace(/(["'])__ARPELY_PRECACHE__\1/, JSON.stringify(files))
    .replace('__ARPELY_VERSION__', version)
    .replace(/(["'])__ARPELY_FILE_PATH__\1/, () => JSON.stringify(FILE_PATH.source));
  const handlers = new Map<string, (e: unknown) => void>();
  const self = { registration, location: { origin: ORIGIN }, clients: { claim: async () => undefined }, addEventListener: (type: string, h: (e: unknown) => void) => handlers.set(type, h) };
  runInContext(built, createContext({ self, caches, fetch: async (req: Request) => {
    fetched.push(pathOf(req));
    if (gone.has(pathOf(req))) return new Response('', { status: 404 });
    return offline ? Promise.reject(new TypeError('offline')) : new Response('network');
  }, URL, Response, Request: SiteRequest, DOMException }));
  const lifecycle = async (type: 'install' | 'activate') => {
    let done: Promise<unknown> = Promise.resolve();
    handlers.get(type)?.({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  };
  return {
    /** Asks for one background batch, as src/app/offline.ts does. */
    fill: async (max: number, skip: string[] = []) => {
      let done: Promise<unknown> = Promise.resolve();
      let report: unknown;
      handlers.get('message')?.({ data: { type: 'fill', max, skip }, ports: [{ postMessage: (r: unknown) => (report = r) }], waitUntil: (p: Promise<unknown>) => (done = p) });
      await done;
      return report as { saved: number; total: number; left: number; error?: string };
    },
    install: () => lifecycle('install'),
    activate: () => lifecycle('activate'),
    get: async (path: string) => {
      let res = null as Promise<Response> | null;
      handlers.get('fetch')?.({ request: navigates(path) ? { method: 'GET', url: ORIGIN + path, mode: 'navigate' } : new Request(ORIGIN + path), respondWith: (p: Promise<Response>) => (res = p), waitUntil: () => undefined });
      if (!res) throw new Error(`${path} was not answered`);
      return (await res).text();
    },
  };
}

/** Installs and activates a deploy's worker. */
async function live(worker: ReturnType<typeof deploy>) {
  await (await worker).install();
  await (await worker).activate();
  return worker;
}

describe('service worker caches', () => {
  it('serves this version’s copy of a file every version caches under the same name', async () => {
    await live(deploy('v1'));
    const v2 = await live(deploy('v2'));
    expect(await v2.get('/app/theme-boot.js')).toBe('arpely-v2');
    // A tab still on v1 finds its own hashed files.
    expect(await v2.get('/assets/app-v1.js')).toBe('arpely-v1');
  });

  it('keeps the cache open tabs run on after an update activated on a full disk', async () => {
    for (const version of ['v1', 'v2', 'v3']) {
      const worker = await deploy(version);
      await worker.install();
      // Nothing more can be saved once v2 is in.
      const { open } = caches;
      if (version === 'v2') caches.open = async (name) => ({ ...(await open(name)), put: () => Promise.reject(new DOMException('full', 'QuotaExceededError')) });
      await worker.activate();
      caches.open = open;
    }
    expect(await caches.keys()).toEqual(['arpely-v2', 'arpely-v3']);
  });

  it('keeps the cache open tabs run on after a full disk refused an update its mark', async () => {
    await live(deploy('v1'));
    full.add('/sw-waiting');
    await expect((await deploy('v2')).install()).rejects.toThrow();
    full.clear();
    expect(await caches.keys()).toEqual(['arpely-v1']);
    await (await deploy('v2')).install();
    await live(deploy('v3'));
    expect(await caches.keys()).toEqual(['arpely-v1', 'arpely-v3']);
  });

  it('keeps the cache open tabs run on when a worker-only deploy waited on the same version', async () => {
    await live(deploy('v1'));
    await (await deploy('v1')).install();
    await live(deploy('v2'));
    expect(await caches.keys()).toEqual(['arpely-v1', 'arpely-v2']);
  });

  it('keeps the cache of a worker from before the waiting mark', async () => {
    // As an older worker left it.
    caches.stores.set('arpely-v1', new Map([['/assets/app-v1.js', 'arpely-v1']]));
    const v2 = await live(deploy('v2'));
    expect(await caches.keys()).toEqual(['arpely-v1', 'arpely-v2']);
    expect(await v2.get('/assets/app-v1.js')).toBe('arpely-v1');
  });

  it('keeps the cache open tabs run on when a newer version was replaced while waiting', async () => {
    await live(deploy('v1'));
    await (await deploy('v2')).install();
    await live(deploy('v3'));
    expect(await caches.keys()).toEqual(['arpely-v1', 'arpely-v3']);
  });

  it('keeps the rolled-back version’s cache, not the newer one it replaced', async () => {
    for (const version of ['v1', 'v2', 'v1', 'v3']) await live(deploy(version));
    expect(await caches.keys()).toEqual(['arpely-v1', 'arpely-v3']);
  });

  it('keeps the cache open tabs run on when a rollback was replaced while waiting', async () => {
    for (const version of ['v1', 'v2']) await live(deploy(version));
    await (await deploy('v1')).install();
    await live(deploy('v3'));
    expect(await caches.keys()).toEqual(['arpely-v2', 'arpely-v3']);
  });

  it('keeps the rolled-back version’s cache when the newer one took over while it was installing', async () => {
    await live(deploy('v1'));
    const v2 = await deploy('v2');
    await v2.install();
    const back = await deploy('v1');
    await back.install();
    registration.installing = {};
    await v2.activate();
    registration.installing = null;
    await back.activate();
    await live(deploy('v3'));
    expect(await caches.keys()).toEqual(['arpely-v1', 'arpely-v3']);
  });

  it('keeps both caches when a full disk refuses a rollback its marks', async () => {
    for (const version of ['v1', 'v2']) await live(deploy(version));
    full.add('/sw-waiting');
    await expect((await deploy('v1')).install()).rejects.toThrow();
    expect(await caches.keys()).toEqual(['arpely-v1', 'arpely-v2']);
    full.clear();
    await live(deploy('v3'));
    expect(await caches.keys()).toEqual(['arpely-v2', 'arpely-v3']);
  });

  it.each(['installing', 'waiting'] as const)('leaves a newer version’s cache alone while that version is %s', async (state) => {
    await live(deploy('v1'));
    const v2 = await deploy('v2');
    await v2.install();
    const v3 = await deploy('v3');
    await v3.install();
    registration[state] = {};
    await v2.activate();
    registration[state] = null;
    expect(await caches.keys()).toContain('arpely-v3');
    await v3.activate();
    expect(await caches.keys()).toEqual(['arpely-v2', 'arpely-v3']);
    offline = true;
    expect(await v3.get('/songs')).toBe('arpely-v3');
  });

  it('boots offline from its own shell after an install whose cache named it /index.html', async () => {
    // As an older deploy left it.
    caches.stores.set('arpely-v1', new Map([['/index.html', 'arpely-v1']]));
    const v2 = await live(deploy('v2'));
    offline = true;
    expect(await v2.get('/songs')).toBe('arpely-v2');
  });
});

describe('background fill', () => {
  it('installs only what boots the app, then saves the rest in batches, skipping the format this browser never plays', async () => {
    const v1 = await deploy('v1');
    await v1.install();
    expect(fetched).toEqual(['/', '/app/theme-boot.js', '/assets/app-v1.js']);
    await v1.activate();
    expect(await v1.fill(0, ['mp3'])).toEqual({ saved: 13, total: 163, left: 2, failed: 0 });
    expect(await v1.fill(1, ['mp3'])).toEqual({ saved: 113, total: 163, left: 1, failed: 0 });
    expect(await v1.fill(3, ['mp3'])).toEqual({ saved: 163, total: 163, left: 0, failed: 0 });
    expect(fetched).not.toContain('/assets/note-a1b2c3d4.mp3');
  });

  it('leaves out a guitar the player doesn’t have, and saves it once they pick it', async () => {
    const other = '/assets/nylon-c3d4e5f6.webm';
    const v1 = await live(deploy('v1', undefined, [[other, 200, 1]]));
    expect(await v1.fill(5, ['mp3', other])).toEqual({ saved: 163, total: 163, left: 0, failed: 0 });
    expect(fetched).not.toContain(other);
    expect(await v1.fill(5, ['mp3'])).toEqual({ saved: 363, total: 363, left: 0, failed: 0 });
  });

  it('skips a file that fails and saves the rest, trying it again only after them', async () => {
    const v1 = await deploy('v1');
    await v1.install();
    gone.add('/assets/note-a1b2c3d4.webm');
    expect(await v1.fill(3, ['mp3'])).toEqual({ saved: 63, total: 163, left: 1, failed: 1 });
    gone.clear();
    expect(await v1.fill(1, ['mp3'])).toEqual({ saved: 163, total: 163, left: 0, failed: 0 });
  });

  it('says the disk is full and keeps what it saved', async () => {
    const v1 = await deploy('v1');
    await v1.install();
    full.add('/assets/art-e5f6a7b8.webp');
    expect(await v1.fill(3, ['mp3'])).toEqual({ saved: 113, total: 163, left: 1, failed: 0, error: 'full' });
  });

  it('carries unchanged files into a new version instead of downloading them again', async () => {
    const v1 = await live(deploy('v1'));
    await v1.fill(9);
    const v2 = await deploy('v2', 'ffff0000');
    fetched = [];
    await v2.install();
    // The new note waits for the fill; the unchanged art is copied; only the new code and the named files download.
    expect(fetched).toEqual(['/', '/app/theme-boot.js', '/assets/app-v2.js']);
    expect(await v2.fill(0)).toEqual({ saved: 63, total: 283, left: 2, failed: 0 });
  });

  it('copies the coach’s clips into a new version while their folder is the same', async () => {
    const clip = '/coach/v2.28d05ce2/best-0.m4a';
    const v1 = await live(deploy('v1', 'a1b2c3d4', [[clip, 9, 1]]));
    await v1.fill(9);
    const v2 = await deploy('v2', 'a1b2c3d4', [[clip, 9, 1], ['/coach/v2.ffff0000/best-0.m4a', 9, 1]]);
    fetched = [];
    await v2.install();
    expect(caches.stores.get('arpely-v2')?.has(clip)).toBe(true);
    await v2.fill(9);
    expect(fetched.filter((p) => p.startsWith('/coach/'))).toEqual(['/coach/v2.ffff0000/best-0.m4a']);
  });

  it('still installs an update when the disk is too full to copy the old files', async () => {
    const v1 = await live(deploy('v1'));
    await v1.fill(9);
    const v2 = await deploy('v2');
    full.add('/assets/art-e5f6a7b8.webp');
    await v2.install();
    expect(caches.stores.get('arpely-v2')?.has('/assets/app-v2.js')).toBe(true);
    full.clear();
    fetched = [];
    expect(await v2.fill(9)).toMatchObject({ left: 0, failed: 0 });
    expect(fetched).toEqual([]);
  });

  it('keeps a file the fill hasn’t reached when the player opens it', async () => {
    const v1 = await deploy('v1');
    await v1.install();
    await v1.get('/assets/note-a1b2c3d4.webm');
    await new Promise((r) => setTimeout(r, 0));
    expect(caches.stores.get('arpely-v1')?.has('/assets/note-a1b2c3d4.webm')).toBe(true);
  });
});
