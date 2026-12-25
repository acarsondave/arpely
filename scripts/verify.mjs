// `npm run verify:smoke`: typecheck, boot the app, check /app renders. Seconds, run it before new work.
// `npm run verify -- <route...> [--first-run]`: screenshots of ONLY those routes (ids like `today` or
// paths like /app/songs) at 390 and 1440, light and dark, into .verify/ with a summary.json.
// Routes open with a sample routine unless --first-run, which keeps the empty first-run library.
// Every route also runs the layout checks in verify-checks.mjs: layers stay inside the viewport
// (320, 390 and 844x390), the phone shell stays put when dragged (Chromium and WebKit as an iPhone), and
// headers share the content's left edge (390 and 1440), and control labels stay inside their control.
// On the overview screens, no text the art sits behind drops under 4.5:1 (320, 390, 1440 and 1920).
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as freePort } from 'node:net';
import { chromium, devices, webkit } from 'playwright-core';
import { createServer } from 'vite';
import { APP_PATHS } from '../src/app/paths.ts';
import { paintBundledFonts } from './fonts.mjs';
import { headersAligned, layersStayInside, shellStaysPut } from './verify-checks.mjs';
import { artContrast } from './verify-art.mjs';
import { focusShows } from './verify-focus.mjs';
import { labelsFit } from './verify-labels.mjs';

const OUT = '.verify';
const VIEWPORTS = [
  { width: 390, height: 844, mobile: true },
  { width: 1440, height: 900, mobile: false },
];
/** The narrowest phone and a phone on its side: the layers must fit both. Shot-free, checks only. */
const NARROW = { width: 320, height: 640, mobile: true };
const SHORT = { width: 844, height: 390, mobile: true };
// A laptop window under its browser chrome: where a pane's content first outgrows the screen.
const LAPTOP = { width: 1280, height: 640, mobile: false };
// Where the room has the most bare art beside a list column.
const WIDE = { width: 1920, height: 1080, mobile: false };
const THEMES = ['light', 'dark'];
const SAMPLE = {
  name: 'Module 6',
  chords: ['G', 'C', 'D'],
  tasks: [
    { title: 'Alternate Picking', minutes: 2, drill: 'picking' },
    { title: 'D Chord Perfect', minutes: 1, drill: 'trainer' },
    { title: '6/8 Strumming', minutes: 2, drill: 'timing' },
    { title: 'Note Finder', minutes: 1, drill: 'finder' },
  ],
};

const args = process.argv.slice(2);
const smoke = args.includes('--smoke');
const firstRun = args.includes('--first-run');
const wanted = args.filter((a) => !a.startsWith('--'));

function routePath(arg) {
  // A query string opens a state of the route (`progress?view=journey`) and names its screenshots.
  const [base, query] = arg.split('?');
  const tag = query ? `-${query.replace(/[^a-z0-9]+/gi, '-')}` : '';
  const hit = base in APP_PATHS ? [base, APP_PATHS[base]] : Object.entries(APP_PATHS).find(([, p]) => p === base.replace(/\/+$/, ''));
  if (!hit) throw new Error(`verify: unknown route "${arg}". Known: ${Object.keys(APP_PATHS).join(', ')}`);
  return { id: hit[0] + tag, path: hit[1] + (query ? `?${query}` : '') };
}

const port = await new Promise((resolve, reject) => {
  const s = freePort().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
  s.on('error', reject);
});

const rendered = () => !!document.getElementById('root')?.childElementCount && !document.getElementById('boot'); // the launch screen

/** Opens the app in a fresh context; resolves once the screen has rendered, with every page error collected. */
async function open(browser, vp, theme, device = {}) {
  const ctx = await browser.newContext({
    ...device,
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.mobile ? 2 : 1,
    isMobile: vp.mobile,
    hasTouch: vp.mobile,
    colorScheme: theme,
    reducedMotion: 'reduce',
  });
  await paintBundledFonts(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${port}${APP_PATHS.today}`);
  await page.waitForFunction(rendered, null, { timeout: 15000 }).catch(() => {
    throw new Error(`The app never rendered. Page errors: ${errors.join(' | ') || 'none'}`);
  });
  return { ctx, page, errors };
}

/**
 * Icons drawn narrower than their size, named by the control they sit in, for example a
 * nowrap label squeezing a flex icon to nothing on a narrow phone. Runs in the page.
 */
function squeezedIcons() {
  return [...document.querySelectorAll('svg[width]')]
    .filter((svg) => {
      const w = svg.getBoundingClientRect().width;
      return svg.checkVisibility() && w < Number(svg.getAttribute('width')) - 0.5;
    })
    .map((svg) => {
      const host = svg.closest('button, a, [role]');
      return (host?.getAttribute('aria-label') || host?.textContent?.trim() || svg.parentElement?.tagName || 'svg').slice(0, 40);
    });
}

async function seed(page) {
  await page.evaluate(async (sample) => {
    const { library } = await import('/src/store/library.ts');
    const { parseImport } = await import('/src/store/model.ts');
    await library.load();
    const parsed = parseImport(JSON.stringify(sample));
    if (!parsed.ok) throw new Error(parsed.message);
    await library.createRoutine({ name: sample.name, chords: sample.chords, tasks: parsed.tasks }, true);
  }, SAMPLE);
}

if (!smoke && wanted.length === 0) {
  console.error('Usage: npm run verify -- <route...> [--first-run]   or   npm run verify:smoke');
  process.exit(2);
}
const targets = smoke ? [] : wanted.map(routePath);

async function show(page, path) {
  await page.goto(`http://127.0.0.1:${port}${path}`);
  await page.waitForFunction(rendered);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
}

/** Prints one check's verdict and records it on the summary row; returns whether it failed. */
function report(row, name, problems) {
  row[name] = problems;
  if (problems.length) console.log(`FAIL ${row.route} ${row.width}${row.height ? `x${row.height}` : ''}${row.engine ? ` ${row.engine}` : ''}${row.theme === 'dark' ? ' dark' : ''} ${name}:\n  ${problems.join('\n  ')}`);
  return problems.length > 0;
}

if (smoke) {
  const tsc = spawnSync('npx', ['tsc', '-b'], { stdio: 'inherit' });
  if (tsc.status !== 0) process.exit(tsc.status ?? 1);
}

const server = await createServer({ logLevel: 'error', server: { port, strictPort: true, host: '127.0.0.1' } });
await server.listen();
const browser = await chromium.launch();
let failed = false;
try {
  if (smoke) {
    const started = Date.now();
    const { ctx, page, errors } = await open(browser, VIEWPORTS[0], 'light');
    const shell = await page.getByRole('navigation').count();
    await ctx.close();
    if (errors.length || shell === 0) {
      failed = true;
      console.error(`verify:smoke FAIL: ${shell === 0 ? 'no navigation rendered; ' : ''}${errors.join(' | ')}`);
    } else console.log(`verify:smoke ok: typecheck clean, the app rendered in ${Date.now() - started} ms with no errors`);
  } else {
    rmSync(OUT, { recursive: true, force: true });
    mkdirSync(OUT, { recursive: true });
    const summary = [];
    for (const vp of VIEWPORTS) {
      for (const theme of THEMES) {
        const { ctx, page, errors } = await open(browser, vp, theme);
        if (!firstRun) await seed(page);
        for (const { id, path } of targets) {
          const before = errors.length;
          await show(page, path);
          const file = `${OUT}/${id}-${vp.width}-${theme}.png`;
          await page.screenshot({ path: file });
          const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          const squeezed = await page.evaluate(squeezedIcons);
          const row = { route: path, width: vp.width, theme, file, errors: errors.slice(before), overflowX, squeezed };
          const art = report(row, 'art', await page.evaluate(artContrast));
          const bad = row.errors.length || overflowX > 0 || squeezed.length || art;
          if (bad) failed = true;
          if (theme === 'light') {
            if (report(row, 'headers', (await headersAligned(page, vp.mobile ? 'phone' : 'desk')).problems)) failed = true;
            if (report(row, 'labels', (await labelsFit(page)).problems)) failed = true;
            if (!vp.mobile) {
              const focus = await focusShows(page);
              row.focusReached = focus.reached;
              if (report(row, 'focus', focus.problems)) failed = true;
              else console.log(`ok   focus ${row.route} ${row.width}: ${focus.reached} controls${focus.skipped ? `, ${focus.skipped} appeared after load and went unchecked` : ''}`);
            }
            if (vp.mobile) {
              const cdp = await ctx.newCDPSession(page);
              if (report(row, 'shell', (await shellStaysPut(page, { cdp })).problems)) failed = true;
              await show(page, path);
              const layers = await layersStayInside(page, () => show(page, path));
              row.layersOpened = layers.opened;
              if (report(row, 'layers', layers.problems)) failed = true;
              await show(page, path);
            }
          }
          summary.push(row);
          console.log(
            `${bad ? 'FAIL' : 'ok  '} ${file}${overflowX > 0 ? ` overflowX=${overflowX}` : ''}${squeezed.length ? ` squeezed icons: ${squeezed.join(', ')}` : ''}${row.errors.length ? ` errors: ${row.errors.join(' | ')}` : ''}`,
          );
        }
        await ctx.close();
      }
    }
    // The narrowest phone and a short one: every layer must still fit. On a short laptop window a wheel past a
    // pane's end must not slide the sidebar or scroll the document under the desktop frame. The widest
    // window shows the most of the doodle tile, so it runs the art check in both themes.
    for (const vp of [NARROW, SHORT, LAPTOP, WIDE]) {
      const { ctx, page } = await open(browser, vp, 'light');
      if (!firstRun) await seed(page);
      for (const { path } of targets) {
        await show(page, path);
        const row = { route: path, width: vp.width, height: vp.height, theme: 'light' };
        if (vp === WIDE) {
          if (report(row, 'art', await page.evaluate(artContrast))) failed = true;
          const dark = await open(browser, vp, 'dark');
          if (!firstRun) await seed(dark.page);
          await show(dark.page, path);
          const darkRow = { ...row, theme: 'dark' };
          if (report(darkRow, 'art', await dark.page.evaluate(artContrast))) failed = true;
          summary.push(darkRow);
          // Hover and press repaint a row that sits bare on the art: measure both on the first one, in dark,
          // where the art is brightest. The desk song list is the only such list today.
          const bare = dark.page.locator('.on-art.hover-fill').first();
          if (await bare.count()) {
            for (const [state, act] of [['hovered', () => bare.hover()], ['pressed', () => dark.page.mouse.down()]]) {
              await act();
              await bare.evaluate((e) => Promise.allSettled(e.getAnimations().map((a) => a.finished)));
              const stateRow = { ...darkRow, route: `${path} (row ${state})` };
              if (report(stateRow, 'art', await dark.page.evaluate(artContrast))) failed = true;
              summary.push(stateRow);
            }
            // Let go off the row, so the press never turns into a pick.
            await dark.page.mouse.move(0, 0);
            await dark.page.mouse.up();
          }
          await dark.ctx.close();
        } else if (vp === LAPTOP) {
          if (report(row, 'shell', (await shellStaysPut(page, { desk: true })).problems)) failed = true;
        } else {
          if (vp === NARROW && report(row, 'art', await page.evaluate(artContrast))) failed = true;
          if (report(row, 'labels', (await labelsFit(page)).problems)) failed = true;
          // Open and bound every layer opener at 320. Nested flows were followed at 390, and are
          // followed again on the short phone, where a nested menu (a sheet's drill picker) runs out of room.
          const layers = await layersStayInside(page, () => show(page, path), { deep: vp === SHORT });
          row.layersOpened = layers.opened;
          if (report(row, 'layers', layers.problems)) failed = true;
        }
        summary.push(row);
      }
      await ctx.close();
    }
    // WebKit as an installed iPhone app: the engine iOS Safari and home-screen PWAs run on.
    {
      const wk = await webkit.launch().catch((err) => {
        throw new Error(`WebKit is missing; run \`npx playwright-core install webkit\` (${err instanceof Error ? err.message.split('\n')[0] : err})`);
      });
      try {
        const { ctx, page } = await open(wk, VIEWPORTS[0], 'light', devices['iPhone 13']);
        if (!firstRun) await seed(page);
        for (const { path } of targets) {
          await show(page, path);
          const row = { route: path, width: VIEWPORTS[0].width, theme: 'light', engine: 'webkit' };
          if (report(row, 'shell', (await shellStaysPut(page)).problems)) failed = true;
          summary.push(row);
        }
        await ctx.close();
        // Safari on a short laptop window, where the page once slid under the desktop frame.
        const desk = await open(wk, LAPTOP, 'light');
        if (!firstRun) await seed(desk.page);
        for (const { path } of targets) {
          await show(desk.page, path);
          const row = { route: path, width: LAPTOP.width, height: LAPTOP.height, theme: 'light', engine: 'webkit' };
          if (report(row, 'shell', (await shellStaysPut(desk.page, { desk: true })).problems)) failed = true;
          summary.push(row);
        }
        await desk.ctx.close();
      } finally {
        await wk.close();
      }
    }
    const checks = summary.filter((r) => r.headers || r.shell || r.layers);
    console.log(`verify: layout checks ${checks.every((r) => ![r.headers, r.shell, r.layers].some((p) => p?.length)) ? 'ok' : 'FAIL'} (${checks.length} route passes, ${summary.reduce((n, r) => n + (r.layersOpened ?? 0), 0)} layers opened)`);
    writeFileSync(`${OUT}/summary.json`, JSON.stringify({ firstRun, ok: !failed, shots: summary }, null, 2));
    console.log(`verify: ${summary.length} shots, summary in ${OUT}/summary.json`);
  }
} catch (err) {
  failed = true;
  console.error(`verify${smoke ? ':smoke' : ''} FAIL: ${err instanceof Error ? err.message : err}`);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
