/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defineConfig, transformWithOxc, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { FILE_PATH, isFilePath } from './src/app/paths.ts';
import { launchBlocker } from './scripts/launch-build.ts';
import { precacheOf } from './scripts/precache.ts';
import { fillPage, writeSeo } from './scripts/seo.ts';
import { headersFile } from './src/worker/headers.ts';

// Every page is the app. The dev server falls back to index.html with the generic head left
// unfilled, so app deep links (and old /app ones) are rewritten here and the head is filled like the build's.
const appFallback: Plugin = {
  name: 'app-fallback',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const path = req.url?.split('?')[0] ?? '';
      if (req.headers.accept?.includes('text/html') && !isFilePath(path)) req.url = '/index.html';
      next();
    });
  },
  transformIndexHtml: { order: 'pre', handler: (html, ctx) => (ctx.server ? fillPage(html, 'today', false) : html) },
};

// The launch screen paints from index.html's inline style, but a stylesheet in the head holds every paint until
// it lands. Moved after the launch screen, it holds only what follows; the module script still waits for it, so the
// app never renders unstyled.
const launchFirst: Plugin = {
  name: 'arpely-launch-first',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const links = html.match(/<link rel="stylesheet"[^>]*>/g) ?? [];
      // After the launch screen, before the no-script intro, so the intro never paints unstyled.
      const anchor = '<main id="intro"';
      if (!links.length || !html.includes(anchor)) throw new Error('Launch screen: no stylesheet or #intro to move it before');
      return links.reduce((out, link) => out.replace(link, ''), html).replace(anchor, `${links.join('')}\n    ${anchor}`);
    },
  },
};

// The service worker needs the final list of built files, which only exists once the bundle is
// written, so it is compiled here instead of as a Vite entry.
const serviceWorker: Plugin = {
  name: 'arpely-service-worker',
  apply: 'build',
  configResolved({ env }) {
    const blocker = process.env.ARPELY_PUBLIC === '1' && launchBlocker(env);
    if (blocker) throw new Error(`Launch build: ${blocker} (docs/SEO.md)`);
  },
  async writeBundle({ dir }) {
    if (!dir) throw new Error('Service worker: the build has no output directory');
    // The search files first, so the precache can leave them out (seo.ts). ARPELY_PUBLIC=1 drops the
    // noindex, and only the arpely.com launch sets it (docs/SEO.md).
    const seo = await writeSeo(dir, process.env.ARPELY_PUBLIC === '1');
    const { files, version } = await precacheOf(dir, new Set(seo));
    const source = await readFile('src/sw/sw.ts', 'utf8');
    const { code } = await transformWithOxc(source, 'sw.ts');
    // The shell is cached under the address the Worker serves it at (src/sw/sw.ts).
    const precache = files.map(([u, bytes, later]) => [u === '/index.html' ? '/' : u, bytes, later]);
    const out = code
      .replace(/(["'])__ARPELY_PRECACHE__\1/, () => JSON.stringify(precache))
      .replace('__ARPELY_VERSION__', version)
      .replace(/(["'])__ARPELY_FILE_PATH__\1/, () => JSON.stringify(FILE_PATH.source));
    if (out.includes('__ARPELY_')) throw new Error('Service worker: a build placeholder was not replaced');
    await writeFile(join(dir, 'sw.js'), out);
    await writeFile(join(dir, '_headers'), headersFile());
  },
};

// Stamped into the diagnostics file, so a report names the build and engine that made it (its tag, if the commit has one).
const git = (args: string) => {
  try {
    return execSync(`git ${args}`, { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
};
const build = { sha: git('rev-parse --short=12 HEAD'), date: new Date().toISOString(), version: (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version, engine: readFileSync('vendor/ear-engine/SOURCE_SHA', 'utf8').trim(), engineTag: existsSync('vendor/ear-engine/SOURCE_TAG') ? readFileSync('vendor/ear-engine/SOURCE_TAG', 'utf8').trim() : null };

export default defineConfig({
  plugins: [react(), tailwind(), appFallback, launchFirst, serviceWorker],
  define: { __ARPELY_BUILD__: JSON.stringify(build) },
  // Tests keep vitest's 5 s default. Import the module at the top of the file: `vi.mock` is hoisted above it, and the
  // cold transform stays out of the test's own time, which a loaded machine can push past any limit. A test that must
  // import inside itself (it stubs globals first) warms it in a `beforeAll` with a long timeout, then calls `vi.resetModules()`.
});
