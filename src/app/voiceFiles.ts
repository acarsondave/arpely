/** The saved coach voices' files: one cache per published folder, marked once complete (coachVoices.ts decides which to use). */

export type Published = { dir: string; bytes: number; files: number; preview: string };

/** Files fetched side by side while saving a voice: quick, without crowding out the screen's own loads. */
const PARALLEL = 4;
/** The cache a saved voice lives in. Not `arpely-`: those belong to app versions, and an update deletes them. */
export const PREFIX = 'coach-';
/** Put in a voice's cache last, so a save cut short (closed tab, lost network) never reads as saved. */
const MARK = 'saved';

export const cacheOf = (v: Published) => `${PREFIX}${v.dir}`;
const markOf = (v: Published) => `/coach/${v.dir}/${MARK}`;
/** Whether this device holds every file of the voice. */
const isComplete = async (v: Published) => (await caches.has(cacheOf(v))) && !!(await (await caches.open(cacheOf(v))).match(markOf(v)));

/** Web Locks, where the browser has them. */
const locks = () => navigator.locks as LockManager | null | undefined;
/** The voice caches this tab has claimed. */
const claimed = new Set<string>();
/** Claims a voice's cache until this tab closes: another tab's cleanup leaves it. Removing the voice in Settings doesn't. */
function claim(name: string): Promise<void> {
  const held = locks();
  if (!held || claimed.has(name)) return Promise.resolve();
  claimed.add(name);
  return new Promise((granted, failed) => {
    held.request(name, { mode: 'shared' }, () => (granted(), new Promise(() => undefined))).catch(failed);
  });
}
/** Whether this tab can play the voice from here on: complete, claimed, and not deleted just before the claim. */
export const claimSaved = async (v: Published) => (await isComplete(v)) && (await claim(cacheOf(v)), isComplete(v));
/** Deletes a voice's cache unless a tab still plays from it; the next launch tries again. */
export async function dropUnused(name: string): Promise<void> {
  const held = locks();
  if (!held) return void (await caches.delete(name));
  await held.request(name, { ifAvailable: true }, async (free) => free && caches.delete(name));
}

/**
 * Notes in the older copy that its replacement didn't fit, so each launch doesn't download it only to fill the
 * phone again. Gone with that copy: a voice removed and picked again, or published again, gets a fresh try.
 */
const fullMark = (v: Published) => `/coach/${v.dir}/full`;
export const noteFull = async (oldDir: string, v: Published) => (await caches.open(`${PREFIX}${oldDir}`)).put(fullMark(v), new Response(null));
export const wasFull = async (oldDir: string, v: Published) => !!(await (await caches.open(`${PREFIX}${oldDir}`)).match(fullMark(v)));

/**
 * Fetches a voice into its own cache and marks it complete. Files kept from an interrupted save are reused.
 * `going` is told the bytes so far, and stops the save by returning false. A full disk keeps nothing half-saved;
 * any other stop keeps what came, for the next try.
 */
export async function save(v: Published, going: (got: number) => boolean): Promise<void> {
  try {
    const cache = await caches.open(cacheOf(v));
    const manifest = (await (await get(`/coach/${v.dir}/manifest.json`)).json()) as { lines: Record<string, [number, number][]> };
    const urls = [`/coach/${v.dir}/manifest.json`, ...Object.entries(manifest.lines).flatMap(([key, takes]) => takes.map(([t]) => `/coach/${v.dir}/${key}-${t}.m4a`))];
    let got = 0;
    let next = 0;
    // The first failure stops every worker, so none of them reports progress over the error or files after it.
    let stopped = false;
    const worker = async () => {
      while (next < urls.length && !stopped) {
        const url = urls[next++] as string;
        let res = await cache.match(url);
        if (!res) {
          res = await get(url);
          await cache.put(url, res.clone());
        }
        got += Number(res.headers.get('content-length')) || (await res.arrayBuffer()).byteLength;
        if (!stopped && !going(got)) stopped = true;
      }
    };
    const runs = await Promise.allSettled(Array.from({ length: PARALLEL }, () => worker().catch((err: unknown) => {
      stopped = true;
      throw err;
    })));
    const failure = runs.find((r) => r.status === 'rejected');
    if (failure) throw failure.reason;
    if (!stopped) await cache.put(markOf(v), new Response(null));
  } catch (err) {
    if (isFull(err)) await caches.delete(cacheOf(v));
    throw err;
  }
}
export const isFull = (err: unknown) => err instanceof DOMException && err.name === 'QuotaExceededError';

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res;
}
