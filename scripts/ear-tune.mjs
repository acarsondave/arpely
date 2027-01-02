// Finding a tune by ear, for `npm run verify:ear -- tune`: with a microphone, without one, and an earlier tune from memory.
import { TUNES, midiAt, noteName, tab } from '../src/ear/notes.ts';
import { five, keptRun, press, secondsLeft, string, until, words } from './ear-page.mjs';

const [MARY, TWINKLE] = TUNES;
const SPOTS = tab(MARY, 0);
/** Everything there is to read on the screen at once, with the strings and frets that the neck names. */
const MOST_WORDS = 40;
const read = (page) =>
  page.evaluate(() => {
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement;
      if (!el?.checkVisibility({ checkOpacity: true, visibilityProperty: true }) || el.closest('.sr-only, script, style')) continue;
      const said = walk.currentNode.data.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w));
      // The notes written in the tab are what he found, not something to read.
      if (!el.closest('[data-track]')) out.push(...said);
    }
    return out;
  });
/** What is written in the tab, as the eye and a screen reader get it. */
const written = (page) =>
  page.getByRole('region', { name: /^Tab of/ }).evaluate((el) => {
    const seen = [...el.querySelectorAll('[data-track] span.num.grid')].map((x) => Number(x.textContent));
    const told = [...el.querySelectorAll('[role=img]')].flatMap((x) => [...(x.getAttribute('aria-label') ?? '').matchAll(/fret (\d+)/g)].map((m) => Number(m[1])));
    return { seen, told };
  });
const neck = (page) => page.getByRole('img', { name: /string \d, fret \d+/ }).first();
const onNeck = async (page) => ((await neck(page).getAttribute('aria-label')) ?? '').split('. ').map((x) => x.split(':')[0]).sort();
const names = (from, to) => [...new Set(MARY.notes.slice(from, to).map((n) => noteName(60 + n).replace('#', '\u266f')))].sort();
/** Where the picture, the tab and the keys are. */
const places = (page) =>
  page.evaluate(() =>
    ['[aria-label*="string "][role=img]', '[aria-label^="Tab of"]', '[data-tools]'].map((q) => {
      const b = document.querySelector(q)?.getBoundingClientRect();
      return b && [b.x, b.y, b.width, b.height].map(Math.round).join(' ');
    }).join(' / '),
  );
const play = async (page, from, to, tune = MARY) => {
  for (const n of tune.notes.slice(from, to)) await string(page, 60 + n, 0.45);
};
/** The notes that ripple on the neck for so many seconds. */
const ripples = (page, sec) =>
  page.evaluate(async (ms) => {
    const seen = new Set();
    for (const end = performance.now() + ms; performance.now() < end; await new Promise((ok) => setTimeout(ok, 50)))
      for (const r of document.querySelectorAll('[aria-label*="string "][role=img] .b1-ripple')) seen.add(r.parentElement.textContent);
    return [...seen].sort();
  }, sec * 1000);

export function tuneParts({ open, held, check, desk, sizes, log, at }) {
  const same = (label, a, b) => check(label, JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)}, not ${JSON.stringify(b)}`);
  const short = async (page, when) => {
    const all = await read(page);
    check(`${when}: ${all.length} words`, all.length <= MOST_WORDS, all.join(' '));
  };
  const isWritten = async (page, label, count, spots = SPOTS) => {
    const { seen, told } = await written(page);
    const want = spots.slice(0, count).map((x) => x.fret);
    same(label, seen, want);
    same(`${label}, for a screen reader too`, told, want);
  };
  const look = async (page, name) => {
    await short(page, name);
    await held(page, name, sizes);
  };

  return {
    async tune() {
      const { ctx, page, errors } = await open({ log, seconds: 300 });
      check('it asks which tune', await until(page, 'Pick a tune', 30_000), await words(page));
      const choices = page.getByRole('group', { name: 'Tune' }).getByRole('button');
      check('four tunes, the next one on the path first', (await choices.count()) === 4 && (await choices.first().textContent()) === MARY.name);
      await look(page, 'tune-pick');
      if (desk) await page.keyboard.press('1');
      else await choices.first().click();

      check('he hears the first line', await until(page, 'Listen.*Line 1 of 4'), await words(page));
      const still = await places(page);
      const stays = async (when) => same(`nothing has moved: ${when}`, await places(page), still);
      await short(page, 'tune-hear');
      await isWritten(page, 'nothing is written yet', 0);
      same('the neck shows where to start', await onNeck(page), ['C']);
      same('and none of what sounds', await ripples(page, 2), []);
      check('then it is his voice', await until(page, 'Now you sing it'), await words(page));
      await stays('sing');
      await short(page, 'tune-sing');
      await string(page, 60, 0.5);
      check('which is not marked', /Now you sing it/.test(await words(page)), await words(page));
      check('then the guitar, and where the hand goes', await until(page, 'Now on the guitar.*string 3, fret 5, first finger'), await words(page));
      await stays('find');
      await isWritten(page, 'still nothing is written', 0);
      await look(page, 'tune-start');
      await string(page, 61, 0.5);
      check('a wrong note only waits', await until(page, 'Not that one.*string 3, fret 5'), await words(page));
      await stays('wrong');
      await short(page, 'tune-wrong');

      await play(page, 0, 3);
      await page.waitForTimeout(300);
      await isWritten(page, 'three notes found, three written', 3);
      same('the same three on the neck', await onNeck(page), names(0, 3));
      await stays('three notes');
      await look(page, 'tune-three');
      const a = await five(page, 'Hear again', 4.1, 7);
      check(`the line again, as often as he likes: ${a.times} times for ${a.spent} s`, a.times === 5 && a.spent <= 3);
      await press(page, 'Hear again');
      same('its notes stay off the neck', await ripples(page, 3.8), []);
      await page.waitForTimeout(600);
      await press(page, 'Play mine so far');
      same('what he has sounds, and ripples', await ripples(page, 1.8), names(0, 3));
      await isWritten(page, 'he keeps his place', 3);
      await page.waitForTimeout(500);

      await play(page, 3, 7);
      check('the line is found', await until(page, 'Got it'), await words(page));
      await short(page, 'tune-got');
      await stays('got it');
      check('the next one comes by itself', await until(page, 'Line 2 of 4'), await words(page));
      await isWritten(page, 'seven notes stay written', 7);
      same('the neck waits on the last one', await onNeck(page), ['C']);
      check('the guitar again', await until(page, 'Now on the guitar'), await words(page));
      check('without giving away where it starts', !/string/.test(await words(page)), await words(page));
      await look(page, 'tune-seven');
      await play(page, 7, 9);
      await page.waitForTimeout(300);
      await press(page, 'Show tab');
      await page.waitForTimeout(200);
      await isWritten(page, 'its tab on request, and no more than its own line', 13);
      await stays('shown');
      await look(page, 'tune-shown');
      await play(page, 9, 13);
      for (const [n, from, to] of [[3, 13, 20], [4, 20, 26]]) {
        await until(page, `Line ${n} of 4`);
        await until(page, 'Now on the guitar');
        await isWritten(page, `line ${n} starts with ${from} written`, from);
        await play(page, from, to);
      }

      check('then all of it', await until(page, 'Now the whole tune'), await words(page));
      await isWritten(page, 'from memory, so the tab is empty', 0);
      await page.waitForTimeout(2200);
      await stays('the whole tune');
      await play(page, 0, 5);
      await page.waitForTimeout(300);
      await isWritten(page, 'it is written again as he plays', 5);
      await look(page, 'tune-whole');
      await press(page, 'First note');
      same('the first note shows where that was', await ripples(page, 1), ['C']);
      await page.waitForTimeout(1200);
      await press(page, 'Hear it all');
      same('the tune shows nothing', await ripples(page, 3), []);
      await press(page, 'First note');
      await page.waitForTimeout(2200);
      await play(page, 5, 26);
      check('found, and it says how', await until(page, 'Found with the tab'), await words(page));
      await isWritten(page, 'all of it written', 26);
      await stays('done');
      await look(page, 'tune-done');
      await press(page, 'Next');
      const run = await keptRun(page, 'tune');
      check('kept: 26 of 26, with the tab', run?.right === 26 && run.asked === 26 && run.peeked === true && run.tune === 'mary', JSON.stringify(run));
      check('and there is another to pick', await until(page, 'Pick a tune'), await words(page));
      return { ctx, errors };
    },
    async 'tune-quiet'() {
      const { ctx, page, errors } = await open({ log, seconds: 300, refuse: true });
      await page.getByRole('button', { name: 'Go on without it' }).click({ timeout: 30_000 });
      await until(page, 'Pick a tune');
      await page.getByRole('button', { name: 'Twinkle Twinkle' }).click();
      check('without the mic: the tune he picked', await until(page, 'Line 1 of 2'), await words(page));
      check('found is for him to say', await until(page, 'Now on the guitar', 20_000), await words(page));
      await look(page, 'tune-quiet');
      await press(page, 'Found it');
      check('and it goes on', (await until(page, 'Got it')) && (await until(page, 'Line 2 of 2')), await words(page));
      const { seen } = await written(page);
      check('with the line written down', seen.length === 7, seen.join(' '));
      await until(page, 'Now on the guitar', 20_000);
      await press(page, 'Found it');
      check('then all of it', await until(page, 'Now the whole tune'), await words(page));
      await press(page, 'I had it');
      check('found by ear', await until(page, 'Found by ear'), await words(page));
      return { ctx, errors };
    },
    async 'tune-recall'() {
      const was = { at: at + 5000, kind: 'tune', tune: 'mary', place: 1, right: 26, asked: 26 };
      const { ctx, page, errors } = await open({ log: { ...log, t: was }, seconds: 300 });
      check('an earlier tune comes back from memory', await until(page, 'Play it from memory.*string 4, fret 10, little finger', 30_000), await words(page));
      await isWritten(page, 'with an empty tab', 0);
      await page.waitForTimeout(2200);
      const low = midiAt(MARY.starts[1]);
      for (const n of MARY.notes) await string(page, low + n, 0.45);
      check('still known', await until(page, 'You still know it'), await words(page));
      await short(page, 'tune-recalled');
      check('and it moves on by itself', await until(page, '^(?!You still know it)'), await words(page));
      return { ctx, errors };
    },
    // Its minute is over while the tune is still coming back.
    async 'tune-slow'() {
      const was = { at: at + 5000, kind: 'tune', tune: 'twinkle', place: 0, right: 14, asked: 14 };
      const { ctx, page, errors } = await open({ log: { ...log, t: was }, seconds: 300 });
      check('from memory', await until(page, 'Play it from memory', 30_000), await words(page));
      const from = await secondsLeft(page);
      const spent = async (sec) => { while (from - (await secondsLeft(page)) < sec) await page.waitForTimeout(200); };
      const there = async (when) => check(when, (await page.getByRole('button', { name: 'First note' }).count()) === 1, await words(page));
      await spent(50);
      await play(page, 0, 4, TWINKLE);
      await spent(66);
      await there('a minute is over and he is still at it');
      await play(page, 0, 4, TWINKLE);
      await page.waitForTimeout(300);
      await isWritten(page, 'started over, the four he played stay written', 4, tab(TWINKLE, 0));
      await spent(82);
      await there('notes played again give him time too');
      await play(page, 4, 6, TWINKLE);
      check('without one it ends', await page.getByRole('button', { name: 'First note' }).waitFor({ state: 'detached', timeout: 30_000 }).then(() => true, () => false), await words(page));
      const run = await keptRun(page, 'tune', (r) => r.recall);
      check('kept: 6 of 14', run?.right === 6 && run.asked === 14, JSON.stringify(run));
      return { ctx, errors };
    },
  };
}
