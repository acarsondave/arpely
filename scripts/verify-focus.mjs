// A verify check: every control the keyboard reaches shows that it has focus.

import { lookOf } from './verify-look.mjs';

/** How many Tab presses one route gets; a screen's controls fit well inside it. */
const STOPS = 80;
/** Everything Tab can land on, so `summary`, editable text and native media controls get checked too. */
const CONTROLS = 'a[href], button, input, select, textarea, summary, video[controls], audio[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]';

/**
 * Tabs through the page and reports controls whose focused look is the same as their resting one.
 * An invisible focus ring came up twice in review. The resting look is read
 * for every focusable control before the first Tab, so a control that appears later can't be checked;
 * the walk counts those as skipped. A ring clipped by an `overflow: hidden` ancestor still counts as a
 * change: the check reads styles, not pixels.
 */
export async function focusShows(page) {
  const resting = await page.evaluate(({ look, controls }) => {
    const lookOf = new Function(`return (${look})`)();
    // Blur first, or a control focused on load would have its focused look recorded as rest.
    document.activeElement?.blur();
    const rest = new Map();
    for (const el of document.querySelectorAll(controls))
      if ((el.tabIndex >= 0 || el.closest('[role="grid"]')) && el.checkVisibility()) rest.set(el, lookOf(el));
    window.__focusRest = rest;
    window.__lookOf = lookOf;
    return rest.size;
  }, { look: lookOf.toString(), controls: CONTROLS });
  const problems = [];
  const seen = new Set();
  let [reached, skipped, presses, ends] = [0, 0, 0, 0];
  let [arrow, stepped] = [false, false];
  try {
    for (; presses < STOPS; presses++) {
      const stepping = arrow;
      arrow = false;
      await page.keyboard.press(stepping ? 'ArrowRight' : 'Tab');
      const hit = await page.evaluate(async () => {
        const el = document.activeElement;
        if (!el || el === document.body) return { end: true };
        // Let the ring's transition land, or a ring still fading in reads as rest.
        await new Promise(requestAnimationFrame);
        const family = [el, el.parentElement, el.parentElement?.parentElement, ...el.children].filter(Boolean);
        const moving = family.flatMap((n) => n.getAnimations()).filter((a) => a instanceof CSSTransition);
        let timer;
        const cap = new Promise((r) => (timer = setTimeout(r, 600)));
        await Promise.race([Promise.all(moving.map((a) => a.finished.catch(() => {}))), cap]);
        clearTimeout(timer);
        const rest = window.__focusRest.get(el);
        const name = `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || '').trim().slice(0, 30)}"`;
        // Ids are per page load, so the walk can tell when it has come round to the first control again.
        el.dataset.verifyFocus ??= String(Math.random());
        // Native media controls are several Tab stops on one element, so a repeat there isn't the wrap.
        const media = el.matches('video, audio');
        // A grid that is one Tab stop: its other cells are reached by arrow.
        const roving = Boolean(el.closest('[role="grid"]')?.querySelector('button[tabindex="-1"]'));
        return { id: el.dataset.verifyFocus, name, media, roving, known: rest !== undefined, same: rest === window.__lookOf(el) };
      });
      // A chart scrolled to its bar makes Tab start mid-page, so go round once for the controls before it.
      if (hit.end && ++ends < 2) continue;
      // An arrow at the grid's edge stays put; that isn't the wrap.
      if (stepping && seen.has(hit.id)) continue;
      // Back on the first control after leaving it is the wrap, even when that control is a media element.
      if (hit.end || (seen.has(hit.id) && (!hit.media || (seen.size > 1 && hit.id === seen.values().next().value)))) break;
      if (seen.has(hit.id)) continue;
      seen.add(hit.id);
      // One step by arrow, so a cell that isn't the current one gets checked too.
      if (hit.roving && !stepped) arrow = stepped = true;
      if (!hit.known) {
        skipped++;
        continue;
      }
      reached++;
      if (hit.same) problems.push(`${hit.name} looks the same focused as at rest`);
    }
  } finally {
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('[data-verify-focus]')) delete el.dataset.verifyFocus;
      delete window.__focusRest;
      delete window.__lookOf;
      document.activeElement?.blur();
    });
  }
  // A walk that reached nothing proves nothing, and one cut short by STOPS left controls unchecked.
  if (reached === 0 && resting > 0) problems.push('Tab reached no control');
  if (presses === STOPS) problems.push(`stopped after ${STOPS} Tabs; raise STOPS in scripts/verify-focus.mjs`);
  return { problems, reached, skipped };
}
