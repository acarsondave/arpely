// `npm run verify:ear`: ear training in the real app, with a singer, a guitar and the app's own speaker in the
// microphone (ear-room.mjs). `-- <part>` runs one part, `--desk` on a desktop, `--webkit` in WebKit. Screenshots go to .verify/ear/.
import { mkdirSync } from 'node:fs';
import { createServer as freePort } from 'node:net';
import { chromium, webkit } from 'playwright-core';
import { createServer } from 'vite';
import { INTERVALS, midiAt, TUNES } from '../src/ear/notes.ts';
import { roomScript } from './ear-room.mjs';

const OUT = process.env.EAR_SHOTS ?? '.verify/ear';
mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
const desk = args.includes('--desk');
const engine = args.includes('--webkit') ? webkit : chromium;
let failures = 0;
const check = (label, ok, detail) => {
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${label}${!ok && detail !== undefined ? ` - ${detail}` : ''}`);
};

const port = await new Promise((resolve, reject) => {
  const s = freePort().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
  s.on('error', reject);
});
const server = await createServer({ server: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const BASE = `http://127.0.0.1:${port}`;
const browser = await engine.launch(engine === chromium ? { args: ['--autoplay-policy=no-user-gesture-required'] } : {});

const T0 = Date.now() - 5 * 86_400_000;
const START = { a: { at: T0, kind: 'about' }, b: { at: T0 + 1000, kind: 'note', lo: 45, hi: 60 } };
const go = (to) => ({ ...START, g: { at: T0 + 2000, kind: 'go', to } });
// The desktop and the phone have a shell each, so going from one to the other starts the page over: a run stays in one.
const SIZES = desk
  ? [[1440, 900], [1280, 640]]
  : [[320, 568], [390, 844], [568, 320], [844, 390]];

/** The app on one ear task of a routine saved when it was a quiz; `path` opens a page instead of the task. */
async function open({ log = START, seconds = 60, refuse = false, echo = 0.5, size = desk ? [1440, 900] : [390, 844], theme = 'light', mode = 'task', path = '/practice', prefs = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, colorScheme: theme, hasTouch: size[0] < 1024, isMobile: engine === chromium && size[0] < 1024 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(roomScript, { echo, refuse });
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.getElementById('boot'), undefined, { timeout: 60_000 });
  await page.evaluate(
    async ({ log, seconds, mode, prefs }) => {
      const db = await new Promise((ok, no) => {
        const r = indexedDB.open('arpely');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      });
      const task = { id: 't', title: 'Interval ear', drill: 'ear', seconds, note: '', answer: 'name', intervals: ['P5', 'P4', 'P8'], ways: ['up'] };
      const tx = db.transaction(['routines', 'meta', 'prefs'], 'readwrite');
      tx.objectStore('routines').put({ id: 'r', name: 'My routine', chords: ['G', 'C', 'D'], tasks: [task], createdAt: 1, updatedAt: 1 }, 'r');
      const meta = tx.objectStore('meta');
      meta.put('r', 'active');
      meta.put({ status: 'completed', step: 3, chords: ['G', 'C', 'D'], heard: [], module: null, mic: true }, 'onboarding');
      const months = {};
      for (const [k, r] of Object.entries(log)) (months[`earLog:${new Date(r.at).toISOString().slice(0, 7)}`] ??= {})[k] = r;
      for (const [k, v] of Object.entries(months)) meta.put(v, k);
      for (const [k, v] of Object.entries({ micTipSeen: true, coachVoice: false, earConfig: { answer: 'sing', intervals: ['P5'], ways: ['down'] }, ...prefs })) tx.objectStore('prefs').put(v, k);
      await new Promise((ok, no) => ((tx.oncomplete = ok), (tx.onerror = () => no(tx.error))));
      db.close();
      sessionStorage.setItem('arpely.session', JSON.stringify({ mode, routineId: 'r', routineName: 'My routine', tasks: [task], createdAt: Date.now() }));
    },
    { log, seconds, mode, prefs },
  );
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.getElementById('boot'), undefined, { timeout: 60_000 });
  if (engine === webkit) await page.locator('h1').first().click({ timeout: 30_000 });
  return { ctx, page, errors };
}
const words = (page) => page.locator('[data-ear-words]').first().innerText({ timeout: 500 }).catch(() => '(no words)');
const until = (page, text, timeout = 15_000) => page.waitForFunction((t) => new RegExp(t, 's').test(document.querySelector('[data-ear-words]')?.textContent ?? ''), text, { timeout }).then(() => true, () => false);
const press = (page, name) => page.getByRole('button', { name, exact: true }).click({ timeout: 5000 });
const voice = (page, midi, sec = 0.9) => page.evaluate(([m, s]) => window.__voice(m, s), [midi, sec]);
const string = (page, midi, sec = 0.7) => page.evaluate(([m, s]) => window.__string(m, s), [midi, sec]);
const stored = (page, store) =>
  page.evaluate(async (name) => {
    const db = await new Promise((ok) => (indexedDB.open('arpely').onsuccess = (e) => ok(e.target.result)));
    const os = db.transaction(name).objectStore(name);
    const read = (r) => new Promise((ok) => (r.onsuccess = () => ok(r.result)));
    const [keys, values] = [read(os.getAllKeys()), read(os.getAll())];
    const all = Object.fromEntries((await keys).map((k, i) => [k, i]));
    const list = await values;
    db.close();
    return Object.fromEntries(Object.entries(all).map(([k, i]) => [k, list[i]]));
  }, store);
const logOf = async (page) => Object.entries(await stored(page, 'meta')).flatMap(([k, v]) => (k.startsWith('earLog:') ? Object.values(v) : []));

/** What must hold on any screen: nothing runs off it, nothing is cut, and what is pressed is big enough to press. */
const laidOut = (page) =>
  page.evaluate(() => {
    const out = [];
    const [w, h] = [innerWidth, innerHeight];
    // A list or a tab that scrolls by itself. The page has a scroller too, which must not excuse what is off the screen.
    const scrolls = (el) => !!el.closest('main .thin-scroll');
    if (document.documentElement.scrollWidth > w) out.push(`the page is ${document.documentElement.scrollWidth} wide`);
    for (const el of document.querySelectorAll('main button, main [role=radio], [data-ear-words] p, main h2')) {
      if (!el.checkVisibility({ checkOpacity: true, visibilityProperty: true }) || el.closest('.sr-only')) continue;
      const b = el.getBoundingClientRect();
      const name = (el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 24);
      if (!b.width) continue;
      if (!scrolls(el) && (b.left < -1 || b.right > w + 1 || b.top < -1 || b.bottom > h + 1)) out.push(`"${name}" is off the screen`);
      if (el.matches('button') && w < 1024 && (b.height < 43.5 || b.width < 43.5)) out.push(`"${name}" is ${Math.round(b.width)}x${Math.round(b.height)}`);
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') out.push(`"${name}" is cut`);
    }
    // A card that hides what runs over it would hide the fault as well.
    for (const el of document.querySelectorAll('main section *, [data-ear-words] *')) {
      const card = el.closest('section');
      const b = el.getBoundingClientRect();
      const c = card?.getBoundingClientRect();
      if (c && b.height && !scrolls(el) && !el.closest('.sr-only, [aria-hidden]') && (b.top < c.top - 1 || b.bottom > c.bottom + 1)) {
        out.push(`"${(el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 24)}" runs over its card`);
        break;
      }
    }
    // The words, the picture and the tools each have their own ground.
    const parts = [...document.querySelectorAll('[data-ear-part]')].filter((e) => e.checkVisibility()).map((e) => [e.dataset.earPart, e.getBoundingClientRect()]).filter(([, b]) => b.height > 0);
    parts.forEach(([a, r], i) => parts.slice(i + 1).forEach(([b, o]) => {
      if (Math.min(r.right, o.right) - Math.max(r.left, o.left) > 1 && Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top) > 1) out.push(`${a} lies over ${b}`);
    }));
    return out;
  });
/** The same moment on every screen, light and dark. */
async function shots(page, name) {
  const was = page.viewportSize();
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    const wrong = await laidOut(page);
    check(`${name} fits ${width}x${height}`, wrong.length === 0, wrong.join('; '));
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme });
      await page.waitForTimeout(350);
      await page.screenshot({ path: `${OUT}/${name}-${width}-${theme}.png` });
    }
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize(was);
}
/** Holds the exercise where it is while it is looked at. */
async function held(page, name) {
  // Space on a focused button presses that button.
  const pause = () => page.evaluate(() => document.activeElement?.blur()).then(() => page.keyboard.press('Space'));
  await pause();
  await shots(page, name);
  await pause();
}
/** The first note, read off the screen as a player would. */
async function rootOf(page) {
  await until(page, 'string \\d, fret \\d+');
  const [, s, f] = /string (\d), fret (\d+)/.exec(await words(page)) ?? [];
  return midiAt({ string: Number(s), fret: Number(f) });
}
const done = (page, timeout = 90_000) => page.getByRole('heading', { name: /Done for today|Nothing answered/ }).waitFor({ timeout }).then(() => true, () => false);

const PARTS = {
  async first() {
    const { ctx, page, errors } = await open({ log: {}, seconds: 200 });
    for (const text of ['The root is home', 'Count names, not frets', 'One shape that moves']) {
      check(text, await until(page, text, 30_000));
      await shots(page, `about-${text.split(' ')[1].replace(',', '')}`);
      await press(page, text.startsWith('One') ? 'Start' : 'Next');
    }
    check('it asks for any note', await until(page, 'Hum any note'));
    await voice(page, 47, 1.1);
    check('a hummed note is taken', await until(page, 'That\u2019s it'));
    check('then a note to match', await until(page, 'Sing that note'));
    await voice(page, 44);
    check('it says higher', await until(page, 'Go higher'), await words(page));
    await held(page, 'find');
    await until(page, 'Sing that note|Go higher');
    await voice(page, 47);
    check('and there', await until(page, 'That\u2019s it'), await words(page));
    return { ctx, errors };
  },
  async question() {
    const { ctx, page, errors } = await open({ seconds: 40 });
    check('it starts with the song', await until(page, 'Sing along', 30_000), await words(page));
    const a = await rootOf(page);
    const b = a + INTERVALS.P5.semitones;
    const low = a >= 52 ? 12 : 0;
    check('its own song and note in the microphone answer nothing', (await until(page, 'Humming is fine')) && /Sing this note/.test(await words(page)), await words(page));
    await page.waitForTimeout(1200);
    check('nor after they have died away', /Sing this note/.test(await words(page)), await words(page));
    await voice(page, a - low);
    check(`the first note${low ? ', an octave down,' : ''} is right`, await until(page, 'Now sing the 5th'), await words(page));
    await page.waitForTimeout(500);
    await string(page, a);
    check('the guitar is not taken for singing', await until(page, 'Sing the 5th first'), await words(page));
    await voice(page, b - low);
    check('then the guitar', await until(page, 'Now play the first note'), await words(page));
    await voice(page, a - low);
    check('singing is not taken for the guitar', /Now play the first note/.test(await words(page)), await words(page));
    await string(page, a);
    check('and the 5th', await until(page, 'Now play the 5th'), await words(page));
    await string(page, b - 1);
    check('a wrong fret says which way', await until(page, '1 fret too low'), await words(page));
    await held(page, 'play');
    await string(page, b);
    check('right', await until(page, 'That\u2019s it'), await words(page));
    await page.screenshot({ path: `${OUT}/right.png` });
    check('the next one starts from another note', (await until(page, 'Listen')) && (await rootOf(page)) !== a);
    const c = await rootOf(page);
    await until(page, 'Sing this note');
    await voice(page, c);
    await until(page, 'Now sing the 5th');
    await voice(page, c + 5);
    await until(page, 'play the first');
    await string(page, c);
    await until(page, 'Now play the 5th');
    await string(page, c + 7);
    check('a 4th sung for a 5th is named', await until(page, 'too low.*That was a 4th'), await words(page));
    await held(page, 'wrong');
    check('it ends by itself', await done(page), await words(page));
    await shots(page, 'done');
    const runs = (await logOf(page)).filter((r) => r.kind === 'learn');
    check('kept once: 1 of 2, on the 5th', runs.length === 1 && runs[0].right === 1 && runs[0].asked === 2 && runs[0].on === 'P5', JSON.stringify(runs));
    await press(page, 'Done');
    await page.waitForTimeout(800);
    const mark = Object.values(await stored(page, 'days')).flatMap((d) => Object.entries(d.marks)).find(([id]) => id === 't')?.[1];
    check('the task is ticked with its score', mark?.score?.text === '50% 5ths' && mark.score.unit === '% 5ths', JSON.stringify(mark));
    await shots(page, 'today');
    return { ctx, errors };
  },
  async sing() {
    const { ctx, page, errors } = await open({ seconds: 90 });
    await until(page, 'Sing this note', 30_000);
    await held(page, 'sing');
    await press(page, 'Song');
    await page.getByRole('menuitemradio', { name: 'Star Wars' }).or(page.getByRole('menuitem', { name: 'Star Wars' })).click();
    check('another song starts the question over', await until(page, 'Sing along.*Star Wars'), await words(page));
    return { ctx, errors };
  },
  async tell() {
    const { ctx, page, errors } = await open({ log: go(4), seconds: 60 });
    await until(page, 'Listen', 30_000);
    await until(page, 'First guess');
    const pick = page.getByRole('group', { name: 'Interval' }).getByRole('button');
    check('two buttons for two intervals', (await pick.count()) === 2);
    await pick.first().click();
    check('a first guess, then the song', await until(page, 'Check with the song'), await words(page));
    await page.waitForTimeout(2600);
    await held(page, 'tell');
    await pick.first().click();
    check('a verdict', await until(page, 'Right|It was a'), await words(page));
    await page.screenshot({ path: `${OUT}/tell-verdict.png` });
    return { ctx, errors };
  },
  async test() {
    const { ctx, page, errors } = await open({ log: go(7), seconds: 60 });
    check('the test counts to 20', await until(page, '1 of 20', 30_000), await words(page));
    await page.waitForTimeout(3000);
    const pick = page.getByRole('group', { name: 'Interval' }).getByRole('button');
    check('three to pick from', (await pick.count()) === 3);
    await pick.nth(1).click();
    await held(page, 'test');
    check('it gives nothing away', !/Right|It was/.test(await words(page)));
    await press(page, 'Next question');
    check('on to the second', await until(page, '2 of 20'), await words(page));
    return { ctx, errors };
  },
  async tune() {
    const log = { ...START, l1: { at: T0 + 3000, kind: 'learn', on: 'P5', level: 0, right: 7, asked: 8 }, l2: { at: T0 + 4000, kind: 'learn', on: 'P5', level: 1, right: 7, asked: 8 } };
    const { ctx, page, errors } = await open({ log, seconds: 90 });
    check('it says where to start', await until(page, 'string 3, fret 5', 30_000), await words(page));
    await page.waitForTimeout(2200);
    await string(page, 61, 0.5);
    check('a wrong note only waits', await until(page, 'Not that one'), await words(page));
    await held(page, 'tune');
    await page.waitForTimeout(400);
    for (const n of TUNES[0].notes.slice(0, 7)) await string(page, 60 + n, 0.45);
    await page.waitForTimeout(400);
    const at = await page.getByRole('img', { name: / of \d+ notes/ }).first().getAttribute('aria-label');
    check('seven notes on', /^7 of/.test(at ?? ''), at);
    await press(page, 'Show tab');
    await page.waitForTimeout(300);
    await held(page, 'tab');
    await page.waitForTimeout(400);
    for (const n of TUNES[0].notes.slice(7)) await string(page, 60 + n, 0.45);
    check('found', await until(page, 'You found it'), await words(page));
    await held(page, 'found');
    return { ctx, errors };
  },
  async leave() {
    const { ctx, page, errors } = await open({ log: go(4), seconds: 60 });
    const pick = page.getByRole('group', { name: 'Interval' }).getByRole('button');
    await until(page, 'First guess', 30_000);
    await pick.first().click();
    await page.waitForTimeout(3500);
    await pick.first().click();
    await until(page, 'Right|It was a');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
    const kept = (await logOf(page)).filter((r) => r.kind === 'tell');
    check('what was answered is kept, once', kept.length === 1 && kept[0].asked === 1, JSON.stringify(kept));
    return { ctx, errors };
  },
  async refused() {
    const { ctx, page, errors } = await open({ refuse: true });
    const without = page.getByRole('button', { name: 'Go on without it' });
    check('it offers to go on without', await without.waitFor({ timeout: 30_000 }).then(() => true, () => false));
    await shots(page, 'refused');
    await without.click();
    check('he judges himself, and it says so', await page.getByText('No mic, so you judge it yourself').first().waitFor({ timeout: 10_000 }).then(() => true, () => false));
    await until(page, 'Sing this note');
    await press(page, 'I sang it');
    await press(page, 'I sang it');
    await until(page, 'Check it on the guitar');
    await held(page, 'judge');
    await press(page, 'I had it');
    check('and goes on', await until(page, 'That\u2019s it'), await words(page));
    return { ctx, errors };
  },
  async lost() {
    const { ctx, page, errors } = await open({ seconds: 60 });
    await until(page, 'Sing this note', 30_000);
    const clock = () => page.evaluate(() => /(\d):(\d\d)/.exec(document.querySelector('main')?.textContent ?? '')?.slice(1).map(Number) ?? []).then(([m, s]) => m * 60 + s);
    await page.waitForTimeout(3000);
    const before = await clock();
    await page.evaluate(() => {
      window.__refuse = true;
      window.__lose();
    });
    const retry = page.getByRole('button', { name: 'Try again' });
    check('a microphone that goes away is said', await retry.waitFor({ timeout: 15_000 }).then(() => true, () => false));
    await page.waitForTimeout(4000);
    await page.evaluate(() => (window.__refuse = false));
    await retry.click();
    await until(page, 'Sing along|Listen|Sing this note');
    const after = await clock();
    check('the clock kept its time', after <= before && after >= before - 3, `${before} then ${after}`);
    return { ctx, errors };
  },
  async setup() {
    const { ctx, page, errors } = await open({ path: '/drills?d=ear' });
    await page.getByRole('button', { name: /^Start/ }).waitFor({ timeout: 30_000 });
    await shots(page, 'setup');
    await page.getByRole('button', { name: /5th or 4th/ }).click();
    await shots(page, 'setup-picked');
    await page.getByRole('button', { name: /^Start/ }).click();
    check('a step picked is the one that runs', await until(page, 'First guess|Listen', 30_000), await words(page));
    check('and it is kept', (await logOf(page)).some((r) => r.kind === 'go' && r.to === 4));
    return { ctx, errors };
  },
};

for (const [name, run] of Object.entries(PARTS)) {
  if (only.length && !only.includes(name)) continue;
  console.log(`\n${name}`);
  try {
    const { ctx, errors } = await run();
    check('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  } catch (err) {
    for (const page of browser.contexts().flatMap((c) => c.pages())) await page.screenshot({ path: `${OUT}/failed-${name}.png` }).catch(() => undefined);
    check(`${name} runs to its end`, false, err instanceof Error ? err.message.split('\n').slice(0, 3).join(' ') : err);
  }
}
await browser.close();
await server.close();
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
