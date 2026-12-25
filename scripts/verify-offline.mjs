// `npm run verify:offline [outDir]` after `npm run build`: serves dist the way the Worker does, lets the
// service worker install and run the background fill in Chromium and WebKit, then cuts the network and reloads.
// Fails when the fill doesn't finish, fetches the format the browser doesn't play, or a saved note won't load offline.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, webkit } = require('playwright-core');

const DIST = new URL('../dist', import.meta.url).pathname;
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webm': 'audio/webm', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.json': 'application/json' };
const log = [];
let down = false;
const server = createServer(async (req, res) => {
  if (down) return req.socket.destroy();
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  log.push(path);
  let file = join(DIST, path);
  try { if ((await stat(file)).isDirectory()) throw 0; } catch { file = join(DIST, 'index.html'); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': path.startsWith('/assets/') ? 'max-age=31536000' : 'no-cache' });
  res.end(await readFile(file));
}).listen(0);
const base = `http://localhost:${server.address().port}`;
const out = process.argv[2] ?? join(tmpdir(), 'arpely-verify-offline');
mkdirSync(out, { recursive: true });
let failed = false;

for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await type.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  log.length = 0;
  await page.goto(base + '/settings');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const firstLoad = log.length;
  // Idle: the fill runs in quiet moments. Wait until the row says ready (up to 3 min: the coach's 800 or so clips take WebKit over one).
  const row = page.locator('text=Available offline').first();
  await row.waitFor({ timeout: 15000 });
  const t0 = Date.now();
  let value = '';
  while (Date.now() - t0 < 180_000) {
    value = await page.evaluate(() => [...document.querySelectorAll('button,div')].find((e) => e.textContent?.startsWith('Available offline') && e.children.length < 6)?.textContent ?? '');
    if (/MB/.test(value)) break;
    await page.waitForTimeout(1000);
  }
  const media = log.filter((p) => /\.(webm|mp3|webp)$/.test(p));
  const codecs = { webm: media.filter((p) => p.endsWith('.webm')).length, mp3: media.filter((p) => p.endsWith('.mp3')).length };
  const cached = await page.evaluate(async () => { const n = (await caches.keys()).find((k) => k.startsWith('arpely-')); return (await (await caches.open(n)).keys()).length; });
  await row.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${out}/settings-${name}.png` });
  if (name === 'chromium') {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.screenshot({ path: `${out}/settings-${name}-dark.png` });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base + '/settings');
    await page.locator('text=Available offline').first().waitFor();
    await page.waitForTimeout(1500);
    await page.locator('text=Available offline').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/settings-desk.png` });
    await page.setViewportSize({ width: 320, height: 700 });
    await page.locator('text=Available offline').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/settings-320.png` });
    await page.setViewportSize({ width: 390, height: 844 });
  }
  // Offline reload: the app and its notes still load.
  down = true;
  await page.reload();
  await page.locator('text=Available offline').first().waitFor({ timeout: 15000 });
  const notes = await page.evaluate(async () => {
    const urls = performance.getEntriesByType('resource').map((r) => r.name);
    const n = (await caches.keys()).find((k) => k.startsWith('arpely-'));
    const keys = (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname);
    const note = keys.find((k) => /\.(webm|mp3)$/.test(k));
    const res = await fetch(note);
    return { note, ok: res.ok, bytes: (await res.arrayBuffer()).byteLength, urls: urls.length };
  });
  console.log(JSON.stringify({ name, firstLoad, ms: Date.now() - t0, value, codecs, cached, offlineNote: notes, persisted: await page.evaluate(() => navigator.storage.persisted()), errors: errors.slice(0, 5) }));
  const fail = !/MB/.test(value) || (codecs.webm > 0 && codecs.mp3 > 0) || !notes.ok || errors.length > 0;
  if (fail) { failed = true; console.error(`${name}: offline check FAILED`); }
  down = false;
  await browser.close();
}
server.close();
process.exit(failed ? 1 : 0);
