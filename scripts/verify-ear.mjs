// `npm run verify:ear`: ear training in the real app, with a singer, a guitar and the app's own speaker in the
// microphone (ear-room.mjs). `-- <part>` runs one part, `--desk` on a desktop, `--webkit` in WebKit. Screenshots go to .verify/ear/.
import { mkdirSync } from 'node:fs';
import { createServer as freePort } from 'node:net';
import { chromium, webkit } from 'playwright-core';
import { createServer } from 'vite';
import { INTERVALS, TUNES } from '../src/ear/notes.ts';
import { answers, done, five, keptRun, laidOut, logOf, press, rootOf, secondsLeft, stepAndStart, stored, string, until, voice, words } from './ear-page.mjs';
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
async function open({ log = START, seconds = 60, refuse = false, echo = 0.5, size = desk ? [1440, 900] : [390, 844], theme = 'light', mode = 'task', then = [], path = '/practice', prefs = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, colorScheme: theme, hasTouch: size[0] < 1024, isMobile: engine === chromium && size[0] < 1024 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(roomScript, { echo, refuse });
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.getElementById('boot'), undefined, { timeout: 60_000 });
  await page.evaluate(
    async ({ log, seconds, mode, then, prefs }) => {
      const db = await new Promise((ok, no) => {
        const r = indexedDB.open('arpely');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      });
      const task = { id: 't', title: 'Interval ear', drill: 'ear', seconds, note: '', answer: 'name', intervals: ['P5', 'P4', 'P8'], ways: ['up'] };
      const tx = db.transaction(['routines', 'meta', 'prefs'], 'readwrite');
      tx.objectStore('routines').put({ id: 'r', name: 'My routine', chords: ['G', 'C', 'D'], tasks: [task, ...then], createdAt: 1, updatedAt: 1 }, 'r');
      const meta = tx.objectStore('meta');
      meta.put('r', 'active');
      meta.put({ status: 'completed', step: 3, chords: ['G', 'C', 'D'], heard: [], module: null, mic: true }, 'onboarding');
      const months = {};
      for (const [k, r] of Object.entries(log)) (months[`earLog:${new Date(r.at).toISOString().slice(0, 7)}`] ??= {})[k] = r;
      for (const [k, v] of Object.entries(months)) meta.put(v, k);
      for (const [k, v] of Object.entries({ micTipSeen: true, coachVoice: false, earConfig: { answer: 'sing', intervals: ['P5'], ways: ['down'] }, ...prefs })) tx.objectStore('prefs').put(v, k);
      await new Promise((ok, no) => ((tx.oncomplete = ok), (tx.onerror = () => no(tx.error))));
      db.close();
      sessionStorage.setItem('arpely.session', JSON.stringify({ mode, routineId: 'r', routineName: 'My routine', tasks: [task, ...then], createdAt: Date.now() }));
    },
    { log, seconds, mode, then, prefs },
  );
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.getElementById('boot'), undefined, { timeout: 60_000 });
  if (engine === webkit) await page.locator('h1').first().click({ timeout: 30_000 });
  return { ctx, page, errors };
}

/** The same moment on every screen, light and dark. */
async function shots(page, name, sizes = SIZES) {
  const was = page.viewportSize();
  for (const [width, height] of sizes) {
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
async function held(page, name, sizes) {
  // Space on a focused button presses that button.
  const pause = () => page.evaluate(() => document.activeElement?.blur()).then(() => page.keyboard.press('Space'));
  await pause();
  await shots(page, name, sizes);
  await pause();
}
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
    check('it says what to do', await until(page, 'Which one is it', 30_000));
    await page.waitForTimeout(3000);
    const pick = answers(page);
    check('two buttons for two intervals', (await pick.count()) === 2);
    await held(page, 'tell');
    await pick.first().click();
    check('a first guess, then the song', await until(page, 'Check with the song'), await words(page));
    await page.waitForTimeout(3500);
    await pick.first().click();
    check('a verdict', await until(page, 'Right|It was a'), await words(page));
    const verdict = await words(page);
    await page.waitForTimeout(700);
    await press(page, 'Hear again');
    await page.waitForTimeout(2400);
    check('heard again after it, and the next one waits', (await words(page)) === verdict, await words(page));
    await held(page, 'told');
    check('then the next', await until(page, 'Which one is it'), await words(page));
    return { ctx, errors };
  },
  async replay() {
    const { ctx, page, errors } = await open({ log: go(4), seconds: 60 });
    await until(page, 'Which one is it', 30_000);
    await page.waitForTimeout(3500);
    const a = await five(page, 'Hear again', 2.7, 2);
    check('both notes sounded five times', a.times === 5, a.times);
    check(`it cost ${a.spent} s on the clock`, a.spent <= 3);
    check('still the first question, not answered', /Which one is it/.test(await words(page)) && (await answers(page).and(page.locator('[aria-pressed=true]')).count()) === 0, await words(page));
    await answers(page).first().click();
    await until(page, 'Check with the song');
    await page.waitForTimeout(3500);
    await answers(page).first().click();
    await until(page, 'Right|It was');
    await page.keyboard.press('Escape');
    const kept = await keptRun(page, 'tell');
    check('five are in the log', kept?.replays === 5, JSON.stringify(kept));
    await ctx.close();
    const sing = await open({ seconds: 60 });
    await until(sing.page, 'Humming is fine', 30_000);
    const b = await five(sing.page, 'Hear again', 1.5);
    check('singing: the first note sounded five times', b.times === 5, b.times);
    check(`it cost ${b.spent} s on the clock`, b.spent <= 3);
    check('and it still waits for that note', await until(sing.page, 'Sing this note'), await words(sing.page));
    return { ctx: sing.ctx, errors: [...errors, ...sing.errors] };
  },
  async three() {
    const { ctx, page, errors } = await open({ log: go(6), seconds: 60 });
    await until(page, 'Which one is it', 30_000);
    await page.waitForTimeout(3000);
    check('three answers', (await answers(page).count()) === 3);
    const sizes = desk ? SIZES : [...SIZES, [667, 375]];
    await held(page, 'three', sizes);
    await answers(page).nth(1).click();
    await until(page, 'Check with the song');
    await page.waitForTimeout(3500);
    await held(page, 'three-check', sizes);
    return { ctx, errors };
  },
  async test() {
    const { ctx, page, errors } = await open({ log: go(7), seconds: 60 });
    check('the test counts to 20', await until(page, 'Which one is it.*1 of 20', 30_000), await words(page));
    await page.waitForTimeout(3000);
    const pick = answers(page);
    check('three to pick from', (await pick.count()) === 3);
    await pick.nth(1).click();
    await held(page, 'test');
    check('it has no replay of its own', (await page.getByRole('button', { name: 'Hear again' }).count()) === 0);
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
    await five(page, 'First note', 1.4);
    await press(page, 'Whole tune');
    await page.waitForTimeout(1500);
    check('hearing it again keeps the place', /^7 of/.test((await page.getByRole('img', { name: / of \d+ notes/ }).first().getAttribute('aria-label')) ?? ''));
    await press(page, 'First note');
    await page.waitForTimeout(2200);
    await press(page, 'Show tab');
    await page.waitForTimeout(300);
    await held(page, 'tab');
    await page.waitForTimeout(400);
    for (const n of TUNES[0].notes.slice(7)) await string(page, 60 + n, 0.45);
    check('found', await until(page, 'You found it'), await words(page));
    await held(page, 'found');
    return { ctx, errors };
  },
  async coached() {
    const { ctx, page, errors } = await open({ log: go(4), seconds: 25, mode: 'coached', then: [{ id: 'u', title: 'Timer', drill: 'none', seconds: 60, note: '' }], prefs: { coachVoice: true } });
    check('the coach opens it and it starts by itself', await until(page, 'Which one is it', 40_000), await words(page));
    await page.waitForTimeout(3500);
    await held(page, 'coached');
    const a = await five(page, 'Hear again', 2.7, 2);
    check('it can be heard again in a session too', a.times === 5 && a.spent <= 3, JSON.stringify(a));
    await answers(page).first().click();
    await until(page, 'Check with the song');
    await page.waitForTimeout(3500);
    await answers(page).first().click();
    await until(page, 'Right|It was a');
    check('it ends by itself', await done(page, 60_000), await words(page));
    const run = await keptRun(page, 'tell');
    check('kept with its replays', run?.asked === 1 && run.replays === 5, JSON.stringify(run));
    await shots(page, 'coached-done');
    check('then the next task comes by itself', await page.getByText('Timer').first().waitFor({ timeout: 30_000 }).then(() => true, () => false) && !(await done(page, 200)));
    return { ctx, errors };
  },
  async leave() {
    const { ctx, page, errors } = await open({ log: go(4), seconds: 60 });
    const pick = answers(page);
    await until(page, 'Which one is it', 30_000);
    await page.waitForTimeout(3000);
    await pick.first().click();
    await page.waitForTimeout(3500);
    await pick.first().click();
    await until(page, 'Right|It was a');
    await page.keyboard.press('Escape');
    await keptRun(page, 'tell');
    await page.waitForTimeout(500);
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
    await press(page, 'Hear again');
    check('judging himself, he can hear it again', (await until(page, 'Listen')) && (await until(page, 'Check it on the guitar')), await words(page));
    await press(page, 'I had it');
    check('and goes on', await until(page, 'That\u2019s it'), await words(page));
    // Going on without it was for that sitting only.
    check('no choice was saved', !(await stored(page, 'prefs')).earQuiet);
    await page.addInitScript(() => (window.__refuse = false));
    await page.goto(`${BASE}/practice`, { waitUntil: 'domcontentloaded' });
    check('with the mic allowed next time, it listens', await until(page, 'Humming is fine', 40_000), await words(page));
    check('and nobody has to judge himself', (await page.getByRole('button', { name: 'I sang it' }).count()) === 0);
    return { ctx, errors };
  },
  async lost() {
    const { ctx, page, errors } = await open({ seconds: 60 });
    await until(page, 'Sing this note', 30_000);
    await page.waitForTimeout(3000);
    const before = await secondsLeft(page);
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
    const after = await secondsLeft(page);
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
    check('a step picked is the one that runs', await until(page, 'Which one is it', 30_000), await words(page));
    check('and it is kept', (await logOf(page)).some((r) => r.kind === 'go' && r.to === 4));
    if (!desk) {
      // Opened small: the shots above open tall and shrink, which hides where the list starts out.
      const small = await open({ path: '/drills?d=ear', size: [568, 320], log: go(5) });
      const [step, start] = await stepAndStart(small.page);
      check('the step you are on is clear of Start', step.y > 0 && step.y + step.height <= start.y, JSON.stringify(step));
      await small.page.screenshot({ path: `${OUT}/setup-opened-568.png` });
      await small.ctx.close();
    }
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
