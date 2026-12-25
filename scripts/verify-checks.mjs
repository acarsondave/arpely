// Layout checks `npm run verify` runs on every route it shoots. Each returns a list of
// problems; an empty list passes. They measure the live page, so they hold for every screen the
// shared shell and layers render, not one screen at a time.
import { labelsFit } from './verify-labels.mjs';

/** Phone context menus, Quick Setup, InfoTips, sheets: any surface that floats above the page. */
const LAYERS = '[role=dialog], [role=menu], [role=note], [role=listbox], [role=tooltip]';
/** Buttons that open a sheet or swap its content without saying so (Add task, Edit, New, Import...). */
const FLOWS = '^(Add task|Add your first task|More|Edit|Edit task|Edit with AI|New|Import|Notes.*)$';
/** How deep the full pass follows layers opened from layers (Edit > New > its InfoTips). */
const DEPTH = 3;
/** Two frames: long enough for React to commit and the layer to place itself. */
const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/**
 * Runs in the page: what sticks out right now. The document or a scroller going sideways, and any
 * open layer leaving the viewport on any side, clipped by a container, or covered where it starts.
 */
function layerProblems(layers) {
  const w = innerWidth;
  const h = innerHeight;
  const out = [];
  const doc = document.documentElement.scrollWidth - w;
  if (doc > 0) out.push(`page is ${doc}px wider than the viewport`);
  for (const el of document.querySelectorAll('#root *, body > *')) {
    const s = getComputedStyle(el);
    if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && s.overflowY !== 'visible' && el.scrollWidth > el.clientWidth + 1)
      out.push(`${el.tagName.toLowerCase()} scrolls sideways by ${el.scrollWidth - el.clientWidth}px`);
  }
  const open = [...document.querySelectorAll(layers)].filter((el) => el.checkVisibility({ opacityProperty: true }));
  const floating = open.filter((el) => el.getAttribute('aria-modal') !== 'true');
  for (const el of open) {
    const b = el.getBoundingClientRect();
    if (!b.width) continue;
    const name = `${el.getAttribute('role')} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}"`;
    if (b.left < -0.5 || b.right > w + 0.5) out.push(`${name} spans x ${Math.round(b.left)}..${Math.round(b.right)} in a ${w}px viewport`);
    if (b.top < -0.5 || b.bottom > h + 0.5) out.push(`${name} spans y ${Math.round(b.top)}..${Math.round(b.bottom)} in a ${h}px viewport`);
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const r = p.getBoundingClientRect();
      if (b.left < r.left - 0.5 || b.right > r.right + 0.5 || b.top < r.top - 0.5 || b.bottom > r.bottom + 0.5) {
        out.push(`${name} is clipped by a ${p.tagName.toLowerCase()} that hides its overflow`);
        break;
      }
    }
    // A floating layer must be on top where it starts: not under a scrim, a sheet or the nav.
    if (el.getAttribute('aria-modal') !== 'true') {
      const x = Math.min(Math.max(b.left + b.width / 2, 0), w - 1);
      const y = Math.min(Math.max(b.top + Math.min(12, b.height / 2), 0), h - 1);
      const hit = document.elementFromPoint(x, y);
      if (hit && !floating.some((f) => f.contains(hit))) out.push(`${name} is covered by ${hit.tagName.toLowerCase()} at ${Math.round(x)},${Math.round(y)}`);
    }
  }
  return out;
}

/**
 * Runs in the page: marks every control that opens a layer and returns [id, name, kind]. A control
 * opens a layer when it says so (aria-haspopup, aria-expanded) or answers a long press (a React
 * onContextMenu handler: the phone row menus) or is one of the Today flows that open a sheet or swap
 * its content. Offscreen ones count too; they are scrolled to.
 * With `scope`, only openers not marked yet: what the last opener brought (a layer or an inline form).
 */
function markOpeners({ scope, layers, prefix, flows }) {
  const FLOWS = new RegExp(flows);
  const visible = (sel) => [...document.querySelectorAll(sel)].filter((el) => el.checkVisibility());
  const roots = [document.getElementById('root'), ...visible(layers).filter((el) => !el.closest('#root'))];
  // Under a modal sheet only what is inside an open layer can be pressed.
  const modal = visible('[aria-modal=true]').length > 0;
  const props = (el) => el[Object.keys(el).find((k) => k.startsWith('__reactProps$'))];
  const found = new Map();
  for (const root of roots) {
    if (!root) continue;
    for (const el of root.querySelectorAll('[aria-haspopup], [aria-expanded]')) found.set(el, 'press');
    for (const el of root.querySelectorAll('button')) if (!found.has(el) && FLOWS.test((el.getAttribute('aria-label') || el.textContent || '').trim())) found.set(el, 'press');
    for (const el of root.querySelectorAll('*')) if (!found.has(el) && props(el)?.onContextMenu) found.set(el, 'hold');
  }
  return [...found]
    // aria-disabled too: such a button opens nothing.
    .filter(([el]) => el.checkVisibility() && !el.disabled && !el.closest('[aria-disabled=true], [aria-hidden=true], [inert]') && !(modal && !el.closest(layers)))
    .filter(([el]) => !scope || !el.hasAttribute('data-verify-opener'))
    .map(([el, kind], i) => {
      el.setAttribute('data-verify-opener', `${prefix}${i}`);
      return [`${prefix}${i}`, (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30), kind];
    });
}

/** Runs in the page: scrolls the opener to the middle of its scroll area and, for a hold, long-presses it. */
async function bringUp({ id, kind }) {
  const el = document.querySelector(`[data-verify-opener="${id}"]`);
  if (!el) return false;
  el.scrollIntoView({ block: 'center', inline: 'nearest' });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  if (kind === 'hold') {
    const b = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: b.left + 20, clientY: b.top + b.height / 2 }));
  }
  return true;
}

/**
 * What is open and what it says: a flow that swaps a sheet's content changes this without adding a
 * layer, and one that swaps inline (Add task becoming a form) removes its marked opener.
 */
function stateIn(sel) {
  return (
    [...document.querySelectorAll(sel)].filter((el) => el.checkVisibility()).map((el) => `${el.getAttribute('role')}:${el.textContent.trim()}`).join('|') +
    `#${document.querySelectorAll('[data-verify-opener]').length}`
  );
}
const openState = (page) => page.evaluate(stateIn, LAYERS);
/** Waits until the open state is (or, with `differ`, stops being) `state`, polling per frame. */
const waitState = (page, state, differ, timeout = 2000) =>
  page
    .waitForFunction(
      ({ sel, state, differ, id }) => {
        const now =
          [...document.querySelectorAll(sel)].filter((el) => el.checkVisibility()).map((el) => `${el.getAttribute('role')}:${el.textContent.trim()}`).join('|') +
          `#${document.querySelectorAll('[data-verify-opener]').length}`;
        const expanded = id && document.querySelector(`[data-verify-opener="${id}"]`)?.getAttribute('aria-expanded') === 'true';
        return differ ? now !== state || expanded : now === state;
      },
      { sel: LAYERS, state, differ, id: differ?.id },
      { polling: 'raf', timeout },
    )
    .then(() => true, () => false);

/** Presses an opener and fails it unless a layer appeared, a sheet changed, or it reports itself expanded. */
async function pressOpener(page, [id, name, kind]) {
  const before = await openState(page);
  await page.evaluate((sel) => document.querySelectorAll(sel).forEach((el) => el.setAttribute('data-verify-seen', '')), LAYERS);
  if (!(await page.evaluate(bringUp, { id, kind }))) return `"${name}" is gone`;
  if (kind === 'press') {
    const err = await page
      .locator(`[data-verify-opener="${id}"]`)
      .click({ timeout: 5000 })
      .then(() => null)
      .catch((e) => String(e).split('\n')[0]);
    if (err) return `could not press "${name}": ${err}`;
  }
  // Wait for a new layer, a changed sheet or aria-expanded, then two frames for it to place itself.
  await waitState(page, before, { id });
  await page.evaluate(frames);
  const expanded = await page.evaluate((id) => document.querySelector(`[data-verify-opener="${id}"]`)?.getAttribute('aria-expanded'), id);
  if ((await openState(page)) === before && expanded !== 'true') return `"${name}" opened nothing (no new layer, aria-expanded ${expanded ?? 'absent'})`;
  // Tag what this opener brought up, so scrolling it away checks its own layer and nothing else.
  await page.evaluate(
    ({ sel, id }) => document.querySelectorAll(sel).forEach((el) => !el.hasAttribute('data-verify-seen') && el.checkVisibility() && el.setAttribute('data-verify-from', id)),
    { sel: LAYERS, id },
  );
  return null;
}

/**
 * Runs in the page: scrolls the opener's scroll area by a screenful and reports the floating layer it
 * opened if it stayed open once the opener left that area (a menu riding up over the nav, or off
 * screen). Modal sheets are skipped: nothing behind them scrolls.
 */
async function scrollAway(id) {
  const el = document.querySelector(`[data-verify-opener="${id}"]`);
  if (!document.querySelector(`[data-verify-from="${id}"]:not([aria-modal=true])`)) return null;
  let area = el?.parentElement;
  while (area && !(/auto|scroll/.test(getComputedStyle(area).overflowY) && area.scrollHeight > area.clientHeight + 1)) area = area.parentElement;
  if (!el || !area || area === document.body || area === document.documentElement) return null;
  const by = area.scrollTop + area.clientHeight < area.scrollHeight - 1 ? 300 : -300;
  area.scrollTop += by;
  const tick = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await tick();
  const a = el.getBoundingClientRect();
  const v = area.getBoundingClientRect();
  const gone = a.bottom <= v.top || a.top >= v.bottom;
  const open = () => [...document.querySelectorAll(`[data-verify-from="${id}"]:not([aria-modal=true])`)].filter((l) => l.checkVisibility());
  // Closing may wait on an observer callback: give it up to 600ms, but only when it should close.
  for (const t0 = performance.now(); gone && open().length && performance.now() - t0 < 600; ) await tick();
  const left = open();
  return gone && left.length ? `still open after its opener scrolled out of view (opener y ${Math.round(a.top)}, area y ${Math.round(v.top)}..${Math.round(v.bottom)})` : null;
}

/**
 * Check 1: opens every popover, menu, sheet, long-press row menu and InfoTip on the route and fails if a layer
 * leaves the viewport on any side, gets clipped or covered, widens the page, follows its opener out of its scroll
 * area, holds a control label that spills, or if an opener opens nothing. With `deep`, it also opens whatever
 * those open, DEPTH layers deep, for the first opener of each kind (one long-press row stands for all rows; the
 * others are opened and bounded only). `reload` shows the route afresh; a path is replayed from there when needed.
 */
export async function layersStayInside(page, reload, { deep = true } = {}) {
  const followed = new Set();
  // Rows are alike: one long press, or one "More for <routine>", stands for the rest.
  const kindOf = ([, name, kind]) => (kind === 'hold' ? 'hold' : name.replace(/ for .*/, ' for'));
  const depthFor = (opener, at) => {
    if (!deep) return at;
    if (followed.has(kindOf(opener))) return at;
    followed.add(kindOf(opener));
    return DEPTH;
  };
  const problems = (await page.evaluate(layerProblems, LAYERS)).map((p) => `at rest: ${p}`);
  const check = async (label) => problems.push(...[...(await page.evaluate(layerProblems, LAYERS)), ...(await labelsFit(page, LAYERS)).problems].map((p) => `${label}: ${p}`));
  const mark = (scope, prefix) => page.evaluate(markOpeners, { scope, layers: LAYERS, prefix, flows: FLOWS });
  const rest = async () => {
    await page.evaluate((sel) => document.querySelectorAll(sel).forEach((el) => el.checkVisibility() && el.setAttribute('data-verify-rest', '')), LAYERS);
    return mark(false, 'p');
  };
  const atRest = await openState(page);
  const openers = await rest();
  let opened = openers.length;
  // Reopens a path of openers from a fresh page; marking is deterministic, so ids come back the same.
  const replay = async (path) => {
    await reload();
    await rest();
    for (const step of path) {
      if (await pressOpener(page, step)) return false;
      await mark(true, `${step[0]}n`);
    }
    return true;
  };
  const back = async (path, state) => {
    for (let i = 0; i < 3 && (await openState(page)) !== state; i++) {
      await page.keyboard.press('Escape');
      await waitState(page, state, null, 1000);
    }
    if ((await openState(page)) !== state) await replay(path);
  };
  const explore = async (path, state, depth) => {
    const label = path.map((s) => `"${s[1]}"`).join(' > ');
    await check(`open ${label}`);
    if (path.length >= depth) return;
    const nested = await mark(true, `${path.at(-1)[0]}n`);
    opened += nested.length;
    for (const inner of nested) {
      await back(path, state);
      const why = await pressOpener(page, inner);
      if (why) {
        problems.push(`${label} > ${why}`);
        continue;
      }
      await explore([...path, inner], await openState(page), Math.min(depth, depthFor(inner, path.length + 1)));
      const stuck = await page.evaluate(scrollAway, inner[0]);
      if (stuck) problems.push(`${label} > "${inner[1]}" ${stuck}`);
    }
  };
  for (const opener of openers) {
    await back([], atRest);
    if (!(await page.locator(`[data-verify-opener="${opener[0]}"]`).count())) await replay([]);
    const failed = await pressOpener(page, opener);
    if (failed) {
      problems.push(failed);
      continue;
    }
    await explore([opener], await openState(page), depthFor(opener, 1));
    const stuck = await page.evaluate(scrollAway, opener[0]);
    if (stuck) problems.push(`open "${opener[1]}" ${stuck}`);
    await check(`open "${opener[1]}", scrolled`);
  }
  await back([], atRest);
  return { opened, problems: [...new Set(problems)] };
}

/** Runs in the page: where the tab bar and the nav row controls sit, plus what can rubber-band. */
function shellState() {
  const r = (el) => {
    const b = el.getBoundingClientRect();
    return [Math.round(b.left * 2) / 2, Math.round(b.top * 2) / 2];
  };
  // The nav row: controls above the large title at rest (back link, utilities, update pill), marked
  // on the first reading so the second one follows the same elements wherever they went. Only the
  // tabbed shell has one: a page that owns the screen (legal, a settings section) scrolls whole, Back included.
  const tabs = document.querySelector('nav[aria-label="Primary"]');
  if (!document.querySelector('[data-verify-bar]')) {
    const title = (tabs || document.querySelector('[data-nav-row]')) && document.querySelector('main h1');
    const titleTop = title ? title.getBoundingClientRect().top : 0;
    for (const el of document.querySelectorAll('#root a, #root button'))
      if (el.checkVisibility() && el.getBoundingClientRect().bottom <= titleTop + 0.5 && !el.closest('[role=dialog]')) el.setAttribute('data-verify-bar', '');
  }
  const bars = [...document.querySelectorAll('[data-verify-bar]')];
  const marks = Object.fromEntries([...bars.map((el, i) => [`nav ${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 20) || i}`, r(el)]), ...(tabs ? [['tab bar', r(tabs)]] : [])]);
  const loose = [];
  for (const el of [document.documentElement, document.body]) {
    const ob = getComputedStyle(el).overscrollBehaviorY;
    if (ob !== 'none') loose.push(`${el.tagName.toLowerCase()} overscroll-behavior-y is ${ob}, so a drag past the end rubber-bands the whole shell`);
  }
  for (const el of document.querySelectorAll('#root *')) {
    const s = getComputedStyle(el);
    if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1 && s.overscrollBehaviorY === 'auto')
      loose.push(`${el.tagName.toLowerCase()} scroll area hands its overscroll to the page (overscroll-behavior-y: auto)`);
  }
  return { marks, loose, scrollY: Math.round(scrollY), docExtra: document.documentElement.scrollHeight - innerHeight };
}

/**
 * Check 2: scrolls the page's scroll area to the end, then drags and wheels past both ends, and fails
 * if the tab bar or any nav row control moved, if the document itself scrolled, or if a scroll area
 * or the root can hand overscroll to the browser (the iOS rubber band, which no headless engine draws).
 * `desk` keeps only the sidebar and the document checks: desktop panes may chain overscroll, and a
 * pane's own back link scrolls with it by design.
 */
export async function shellStaysPut(page, { cdp, desk = false } = {}) {
  const before = await page.evaluate(shellState);
  if (desk) before.marks = Object.fromEntries(Object.entries(before.marks).filter(([k]) => k === 'tab bar'));
  const problems = desk ? [] : [...new Set(before.loose)];
  if (!desk && !Object.keys(before.marks).length) return { problems };
  const { width, height } = page.viewportSize();
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('#root *')) if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) el.scrollTop = el.scrollHeight;
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  // Mobile WebKit has no wheel; it gets the scroll-to-end and the overscroll-behavior checks.
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.wheel(0, 1200).catch(() => {});
  await page.waitForTimeout(250);
  if (cdp) {
    // A finger dragging up past the end, then down past the top: the gestures that moved the shell.
    for (const yDistance of [-600, 1400]) await cdp.send('Input.synthesizeScrollGesture', { x: width / 2, y: height / 2, yDistance, gestureSourceType: 'touch', speed: 2400 });
    await cdp.send('Input.synthesizeScrollGesture', { x: width / 2, y: height - 40, yDistance: -300, gestureSourceType: 'touch', speed: 2400 });
  }
  await page.waitForTimeout(400);
  const after = await page.evaluate(shellState);
  for (const [k, [x, y]] of Object.entries(before.marks)) {
    const now = after.marks[k];
    if (!now) problems.push(`${k} scrolled out of view`);
    else if (Math.abs(now[0] - x) > 0.5 || Math.abs(now[1] - y) > 0.5) problems.push(`${k} moved from ${x},${y} to ${now[0]},${now[1]}`);
  }
  if (after.scrollY !== 0) problems.push(`the document scrolled to y=${after.scrollY}`);
  if (after.docExtra > 0) problems.push(`the document is ${after.docExtra}px taller than the viewport`);
  return { problems };
}

export { headersAligned } from './verify-headers.mjs';
