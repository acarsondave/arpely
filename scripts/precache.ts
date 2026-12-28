import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import count from '../src/audio/coachCount.json' with { type: 'json' };
import coach from '../src/audio/coachVoices.json' with { type: 'json' };

/** Files the browser never requests from the site, so the service worker must not precache them. */
const NOT_SERVED = new Set(['/sw.js', '/_headers', '/.assetsignore']);
/** The store screenshots only show in the browser's install sheet, which is online by definition. */
const STORE_ONLY = /^\/app\/screenshots\//;
/** The coach's other voices are saved only when picked in Settings, into their own cache (src/app/coachVoices.ts); the count-in ships for all of them. */
const shipped = (coach.voices as Record<string, { dir: string } | undefined>)[coach.default]?.dir;
/* Until the default voice is published nothing under /coach/ is precached; the coach stays quiet. Shipping
   without it fails src/audio/coachVoices.test.ts, not the dev server. */
const onDemand = (url: string) => url.startsWith('/coach/') && !url.startsWith(`/coach/${count.dir}/`) && (!shipped || !url.startsWith(`/coach/${shipped}/`));

/**
 * Sounds and pictures wait for the background fill: they are most of the bytes and no first screen
 * needs all of them, so the install takes only what boots the app. The icons under /app/ stay in the install,
 * since the home-screen launch and the manifest use them.
 */
const MEDIA = /\.(webm|mp3|m4a|webp|png|jpe?g|svg)$/;
const isLater = (url: string) => MEDIA.test(url) && !url.startsWith('/app/');

/** One precached file: its address, its size in bytes and whether it waits for the background fill (1). */
export type PrecacheFile = [url: string, bytes: number, later: 0 | 1];

/**
 * The service worker's precache list for a build output directory, and a version that is a hash of
 * every precached byte (`skip` drops files the app never needs offline, such as each screen's page file and the link preview image): any change to the build makes a new cache and an update prompt, nothing else does.
 */
export async function precacheOf(dir: string, skip: ReadonlySet<string> = new Set()): Promise<{ files: PrecacheFile[]; version: string }> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  const paths = entries
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name))
    .sort();
  const hash = createHash('sha256');
  const files: PrecacheFile[] = [];
  for (const path of paths) {
    const url = '/' + relative(dir, path).split(sep).join('/');
    if (NOT_SERVED.has(url) || STORE_ONLY.test(url) || onDemand(url) || skip.has(url)) continue;
    const bytes = await readFile(path);
    files.push([url, bytes.length, isLater(url) ? 1 : 0]);
    hash.update(url).update(bytes);
  }
  // The tuner and every exercise need the capture worklet; an offline launch without it has no mic.
  if (!files.some(([u]) => /^\/assets\/capture\.worklet-[\w-]+\.js$/.test(u))) {
    throw new Error('Service worker: the capture worklet is missing from the build');
  }
  return { files, version: hash.digest('hex').slice(0, 12) };
}
