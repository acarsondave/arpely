// Offline support for every page, all of them the app. The install caches what boots the app; sounds and
// pictures follow in small background batches the page asks for when the player is idle (src/app/offline.ts).
// Page loads go to the network first so a deploy is never hidden behind a stale page, and fall back to the shell.

declare const self: ServiceWorkerGlobalScope;

/** A built file: its address, its size in bytes, and 1 when it waits for the background fill (scripts/precache.ts). */
type File = [url: string, bytes: number, later: 0 | 1];

// All three are written into the built file by the precache plugin in vite.config.ts. The file test is paths.ts's
// FILE_PATH: this file is built on its own, so it can't import it.
const PRECACHE = '__ARPELY_PRECACHE__' as unknown as readonly File[];
const CACHE = 'arpely-__ARPELY_VERSION__';
const FILE_PATH = new RegExp('__ARPELY_FILE_PATH__');
/** Today's page, which every screen boots from offline. Cached as `/`: the Worker sends `/index.html` there. */
const SHELL = '/';
// Two marks tell which version ran last. Installing adds both and activating needs only to remove them: a full disk
// refuses writes. Creation order can't tell, since a rollback reuses its old cache.
/** On a cache from install until its version activates: no tab has run on it. */
const WAITING = '/sw-waiting';
/** On a cache from install until another version activates. */
const LATEST = '/sw-latest';
const LISTED = new Set(PRECACHE.map(([url]) => url));
/** Vite's hashed names and the coach's hashed folders: the same address always holds the same bytes, so an older version's copy is as good as a download. */
const HASHED = /^\/assets\/.+-[\w-]{8}\.\w+$|^\/coach\/[a-z0-9-]+\.[0-9a-f]{8}\//;

async function olderCopy(url: string): Promise<Response | undefined> {
  for (const name of await caches.keys()) {
    if (!name.startsWith('arpely-') || name === CACHE) continue;
    const hit = await caches.match(url, { cacheName: name });
    if (hit) return hit;
  }
  return undefined;
}

const marked = async (name: string, mark: string) => (await caches.match(mark, { cacheName: name })) !== undefined;

/** The cache of the version that ran last. Caches from before LATEST existed go by creation order, which is keys()' order. */
async function lastRan(names: readonly string[]): Promise<string | undefined> {
  let ran: string | undefined;
  let latest: string | undefined;
  for (const name of names) {
    if (await marked(name, WAITING)) continue;
    ran = name;
    if (await marked(name, LATEST)) latest = name;
  }
  return latest ?? ran;
}

const versions = async () => (await caches.keys()).filter((n) => n.startsWith('arpely-'));

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const existed = await caches.has(CACHE);
      // A deploy that changes only this file keeps the version, so its cache may be the one tabs run on: no marks then.
      const running = (await lastRan(await versions())) === CACHE;
      const cache = await caches.open(CACHE);
      try {
        // WAITING first: LATEST alone would pass for a version that ran.
        if (!running) for (const mark of [WAITING, LATEST]) await cache.put(mark, new Response(null));
      } catch (e) {
        // A new cache left without its marks could pass for one tabs run on. A rolled-back one may still have a tab.
        if (!existed) await caches.delete(CACHE);
        throw e;
      }
      // An update downloads only what changed: unchanged hashed files, the background fill's included, are
      // copied from the version before. The fill's other files wait for the page to ask (fill below).
      const download: Request[] = [];
      for (const [url, , later] of PRECACHE) {
        if (later) continue;
        const old = HASHED.test(url) ? await olderCopy(url) : undefined;
        if (old) await cache.put(url, old);
        // The shell, theme-boot.js and the manifest keep their names, so the HTTP cache may hold the last deploy's copy.
        else download.push(new Request(url, { cache: HASHED.test(url) ? 'default' : 'no-cache' }));
      }
      await cache.addAll(download);
      // Last, and never fatal: on a full disk the update still installs, and the fill copies the rest later.
      try {
        for (const [url, , later] of PRECACHE) {
          const old = later && HASHED.test(url) ? await olderCopy(url) : undefined;
          if (old) await cache.put(url, old);
        }
      } catch (err) {
        console.warn('Update: some offline files were not carried over yet.', err);
      }
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // First, so a failure further on can't leave this version looking like it never ran.
      await caches.open(CACHE).then((c) => c.delete(WAITING)).catch((e) => console.error('sw: waiting mark not removed', e));
      // There already, unless another version activated while this one, the running version then, was reinstalling.
      await caches.open(CACHE).then((c) => c.put(LATEST, new Response(null))).catch((e) => console.warn('sw: latest mark not added', e));
      // Keep the cache of the version active before this one: a tab still running it can then load its lazy files
      // after this version takes over. A version replaced while waiting never ran a tab, so its cache goes.
      const older = (await versions()).filter((n) => n !== CACHE);
      const previous = await lastRan(older);
      for (const name of older) {
        if (await marked(name, WAITING)) continue;
        await caches.open(name).then((c) => c.delete(LATEST)).catch((e) => console.error('sw: latest mark not removed', e));
      }
      // A newer version already on its way may be filling any of these, so the tidying is left to its activation.
      const { installing, waiting } = self.registration;
      if (!installing && !waiting) await Promise.all(older.filter((n) => n !== previous).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

/**
 * The page's request for the next background batch (src/app/offline.ts): `max` files, 0 to only report. `skip` lists
 * what this player doesn't need, as file extensions and whole addresses.
 */
type Fill = { type: 'fill'; max: number; skip: readonly string[] };

/** Files that failed this worker's life, tried after the rest so one bad file never stalls the fill. */
const failedOnce = new Set<string>();

/**
 * Saves up to `max` missing files, one at a time, and reports bytes saved of the total, what's left, how many
 * failed, and `full` when storage refused one. A failed file is skipped, not retried in the same batch.
 */
async function fill({ max, skip }: Fill) {
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  const wanted = PRECACHE.filter(([url]) => !skip.some((x) => url === x || url.endsWith(`.${x}`)));
  const total = wanted.reduce((sum, [, bytes]) => sum + bytes, 0);
  const missing = wanted.filter(([url]) => !have.has(url));
  missing.sort(([a], [b]) => Number(failedOnce.has(a)) - Number(failedOnce.has(b)));
  let saved = total - missing.reduce((sum, [, bytes]) => sum + bytes, 0);
  let left = missing.length;
  let failed = 0;
  for (const [url, bytes] of missing.slice(0, max)) {
    try {
      // A file an older version already saved (the fill ran there before this update) is copied, not downloaded.
      const old = HASHED.test(url) ? await olderCopy(url) : undefined;
      // Low priority, so the batch never holds up what the screen itself is loading. Unhashed names may sit
      // in the HTTP cache from the last deploy, as in the install.
      const res = old ?? (await fetch(new Request(url, { priority: 'low', cache: HASHED.test(url) ? 'default' : 'no-cache' })));
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      await cache.put(url, res);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') return { saved, total, left, failed, error: 'full' as const };
      console.warn('Offline fill: a file failed and is skipped for now.', err);
      failedOnce.add(url);
      failed++;
      continue;
    }
    failedOnce.delete(url);
    saved += bytes;
    left--;
  }
  return { saved, total, left, failed };
}

/** One fill at a time across tabs: two open tabs would otherwise download the same files side by side. */
let filling: Promise<unknown> = Promise.resolve();

self.addEventListener('message', (event) => {
  const data = event.data as { type?: string } | null;
  // The page asks for this when the user accepts the update prompt (src/app/update.ts).
  if (data?.type === 'skip-waiting') void self.skipWaiting();
  else if (data?.type === 'fill') {
    const port = event.ports[0];
    const run = filling.then(() => fill(data as Fill)).then((report) => port?.postMessage(report));
    filling = run.catch(() => undefined);
    event.waitUntil(run);
  }
});

async function navigation(request: Request): Promise<Response> {
  try {
    return await fetch(request);
  } catch (offline) {
    // The cached shell is the one this worker's assets were built with, so it always boots.
    const shell = await caches.match(SHELL, { cacheName: CACHE });
    if (shell) return shell;
    throw offline;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (!FILE_PATH.test(url.pathname.toLowerCase())) event.respondWith(navigation(request));
    return;
  }
  // This version's cache first: theme-boot.js, the manifest and the icons keep their names across
  // versions, and a plain caches.match returns the oldest cache's copy. Then the others, where a tab
  // still on the previous version finds its own hashed lazy files.
  event.respondWith(
    caches
      .match(request, { cacheName: CACHE })
      .then((hit) => hit ?? caches.match(request))
      .then(async (hit) => {
        if (hit) return hit;
        const res = await fetch(request);
        // A listed file the background fill hasn't reached is kept as it arrives, so whatever the player opens
        // works offline next time, Data Saver included. A full disk costs only that copy; the next fill reports it.
        if (res.status === 200 && LISTED.has(url.pathname) && !url.search) {
          const copy = res.clone();
          event.waitUntil(caches.open(CACHE).then((c) => c.put(url.pathname, copy)).catch(() => undefined));
        }
        return res;
      }),
  );
});
