// What `npm run verify:ear` does on ear training's screens: read them, answer them, and check that everything on them fits.
import { midiAt } from '../src/ear/notes.ts';

export const words = (page) => page.locator('[data-ear-words]').first().innerText({ timeout: 500 }).catch(() => '(no words)');
export const until = (page, text, timeout = 15_000) => page.waitForFunction((t) => new RegExp(t, 's').test(document.querySelector('[data-ear-words]')?.textContent ?? ''), text, { timeout }).then(() => true, () => false);
export const press = (page, name) => page.getByRole('button', { name, exact: true }).click({ timeout: 5000 });
export const voice = (page, midi, sec = 0.9) => page.evaluate(([m, s]) => window.__voice(m, s), [midi, sec]);
export const string = (page, midi, sec = 0.7) => page.evaluate(([m, s]) => window.__string(m, s), [midi, sec]);
export const stored = (page, store) =>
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
export const secondsLeft = (page) => page.evaluate(() => /(\d):(\d\d)/.exec(document.querySelector('main')?.textContent ?? '')?.slice(1).map(Number) ?? []).then(([m, s]) => m * 60 + s);
export const logOf = async (page) => Object.entries(await stored(page, 'meta')).flatMap(([k, v]) => (k.startsWith('earLog:') ? Object.values(v) : []));
/** What a part left in the log. It is written as the screen closes, which takes a moment. */
export async function keptRun(page, kind, is = () => true) {
  for (let i = 0; i < 30; i++) {
    const run = (await logOf(page)).find((r) => r.kind === kind && is(r));
    if (run) return run;
    await page.waitForTimeout(100);
  }
}
/** Presses `name` five times, letting each sound out. How many times it sounded, at `each` notes a time, and what it cost on the clock. */
export async function five(page, name, sec, each = 1) {
  // Safari on a Mac plays a file a time, everything else its notes.
  const sounded = () => page.evaluate((n) => window.__plays.length / n + window.__files.filter((f) => f.said === 'ok').length, each);
  const [from, clock] = [await sounded(), await secondsLeft(page)];
  for (let i = 0; i < 5; i++) {
    await press(page, name);
    await page.waitForTimeout(sec * 1000 + 300);
  }
  return { times: (await sounded()) - from, spent: clock - (await secondsLeft(page)) };
}
export const answers = (page) => page.getByRole('group', { name: 'Interval' }).getByRole('button');

/** What must hold on any screen: nothing runs off it, nothing is cut, and what is pressed is big enough to press. */
export const laidOut = (page) =>
  page.evaluate(() => {
    const out = [];
    const [w, h] = [innerWidth, innerHeight];
    // A list or a tab that scrolls by itself. The page has a scroller too, which must not excuse what is off the screen.
    // Today is a page that scrolls as a whole.
    const scrolls = (el) => location.pathname === '/' || !!el.closest('main .thin-scroll');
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
    const parts = [...document.querySelectorAll('[data-ear-part], [data-tools]')].filter((e) => e.checkVisibility()).map((e) => [e.dataset.earPart ?? 'the tools', e.getBoundingClientRect()]).filter(([, b]) => b.height > 0);
    parts.forEach(([a, r], i) => parts.slice(i + 1).forEach(([b, o]) => {
      if (Math.min(r.right, o.right) - Math.max(r.left, o.left) > 1 && Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top) > 1) out.push(`${a} lies over ${b}`);
    }));
    // The replay button stands in the picture's card, and touches nothing else there or around it.
    const replay = document.querySelector('[data-ear-replay]')?.getBoundingClientRect();
    if (replay)
      for (const el of document.querySelectorAll('.ear-dot > span, [data-ear-words], [aria-label="Interval"], main button:not([data-ear-replay])')) {
        const b = el.getBoundingClientRect();
        if (Math.min(replay.right, b.right) - Math.max(replay.left, b.left) > 0 && Math.min(replay.bottom, b.bottom) - Math.max(replay.top, b.top) > 0) out.push(`the replay button touches "${el.textContent.trim().slice(0, 24)}"`);
      }
    return out;
  });
/** The first note, read off the screen as a player would. */
export async function rootOf(page) {
  await until(page, 'string \\d, fret \\d+');
  const [, s, f] = /string (\d), fret (\d+)/.exec(await words(page)) ?? [];
  return midiAt({ string: Number(s), fret: Number(f) });
}
export const done = (page, timeout = 90_000) => page.getByRole('heading', { name: /Done for today|Nothing answered/ }).waitFor({ timeout }).then(() => true, () => false);
/** Where the setup shows the step you are on, and its Start button. */
export async function stepAndStart(page) {
  const start = page.getByRole('button', { name: /^Start/ });
  await start.waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
  return Promise.all([page.locator('[aria-current=step]').boundingBox(), start.boundingBox()]);
}
