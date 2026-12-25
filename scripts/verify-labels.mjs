// A verify check: control labels stay inside their control.

/**
 * Control labels that run past their control: clipped by overflow or spilling out of it,
 * which happens first at 320 px. Deliberate truncation (ellipsis, line clamp) and
 * screen-reader-only text are left alone. Runs in the page, on the whole page or, with `scope`, only inside
 * the open layers it matches (verify-checks.mjs runs it in every sheet, menu and dialog it opens).
 */
function labelSpills(scope) {
  const shown = { checkVisibilityCSS: true, checkOpacity: true };
  const hidden = (el) => {
    const s = getComputedStyle(el);
    return s.clip !== 'auto' || s.clipPath !== 'none' || el.getBoundingClientRect().width <= 1;
  };
  const cut = (el) => {
    const s = getComputedStyle(el);
    return s.textOverflow === 'ellipsis' || (s.webkitLineClamp ?? 'none') !== 'none';
  };
  const problems = new Set();
  const outsides = new Set();
  // Layers already open at rest (data-verify-rest) were checked with the page; don't report them per opener.
  const roots = scope ? [...document.querySelectorAll(scope)].filter((l) => l.checkVisibility(shown) && !l.hasAttribute('data-verify-rest')) : [document];
  for (const host of new Set(roots.flatMap((r) => [...r.querySelectorAll('button, a, [role=button], [role=tab]')]))) {
    if (!host.checkVisibility(shown)) continue;
    const box = host.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) continue;
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      if (!node.textContent.trim() || !el || !el.checkVisibility(shown) || hidden(el)) continue;
      if ([...ancestors(el, host)].some(cut)) continue;
      // Set beside its control on purpose (a headstock key's letter sits past the key, on the panel): only the
      // spill check is skipped. It must still stay on screen and clear of the other keys' letters, below.
      const outside = el.closest('[data-label-outside]');
      if (outside) {
        outsides.add(outside);
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      const past = Math.max(box.left - r.left, r.right - box.right, box.top - r.top, r.bottom - box.bottom);
      if (past > 1) problems.add(`"${node.textContent.trim().slice(0, 30)}" runs ${Math.round(past)}px past its control`);
    }
  }
  const boxes = [...outsides].map((el) => [el, el.getBoundingClientRect()]);
  const name = (el) => `"${el.textContent.trim().slice(0, 30)}"`;
  const meets = (r, o) => Math.min(r.right, o.right) - Math.max(r.left, o.left) > 1 && Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top) > 1;
  // Letters past a board also stand clear of what sits above it: the board's previous sibling and the pitch stage
  // (the sideways electric's E2 once sat 8px under the stage card).
  const besides = (el) => {
    // The nearest earlier sibling that's actually painted, climbing out a level when every one is hidden: an
    // sr-only heading would measure 1px and pass anything.
    let prev = null;
    for (let a = el.closest('ol')?.parentElement; a && !prev; a = a.parentElement) {
      for (let p = a.previousElementSibling; p && !prev; p = p.previousElementSibling) if (p.checkVisibility(shown) && !hidden(p)) prev = p;
    }
    const near = [prev, ...document.querySelectorAll('[aria-label=Pitch]')].filter((n) => n && n.checkVisibility(shown) && !n.contains(el));
    return near.filter((n) => !near.some((m) => m !== n && n.contains(m))); // one report: the innermost box
  };
  // What a row covers: its own box when it paints (a card), else its visible children's, so the empty end of a
  // full-width row (a desktop Seg and Select) isn't counted as sitting over a letter.
  const painted = (n, depth = 0) => {
    const s = getComputedStyle(n);
    const fill = s.backgroundImage !== 'none' || !/^transparent$|[,/]\s*0\)$/.test(s.backgroundColor) || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) + parseFloat(s.borderBottomWidth) > 0;
    const kids = [...n.children].filter((k) => k.checkVisibility(shown) && !hidden(k));
    return fill || !kids.length || depth > 3 ? [n.getBoundingClientRect()] : kids.flatMap((k) => painted(k, depth + 1));
  };
  // A letter's vertical room is the content of whatever scrolls or clips it, not the viewport: a phone on its side
  // scrolls the board below the fold.
  const room = (el) => {
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowY === 'visible') continue;
      // A clipping box shows only its client height; a scroller's whole content can be scrolled to.
      const scrolls = s.overflowY === 'auto' || s.overflowY === 'scroll';
      const top = a.getBoundingClientRect().top + a.clientTop - a.scrollTop;
      return [top, top + (scrolls ? a.scrollHeight : a.clientHeight + a.scrollTop)];
    }
    return [-scrollY, document.documentElement.scrollHeight - scrollY];
  };
  for (const [i, [el, r]] of boxes.entries()) {
    const [top, bottom] = room(el);
    const past = Math.max(-r.left, r.right - innerWidth, top - r.top, r.bottom - bottom);
    if (past > 1) problems.add(`${name(el)} runs ${Math.round(past)}px off screen`);
    for (const [other, o] of boxes.slice(i + 1)) if (meets(r, o)) problems.add(`${name(el)} overlaps ${name(other)}`);
    for (const n of new Set(besides(el))) if (painted(n).some((b) => meets(r, b))) problems.add(`${name(el)} sits under the ${n.getAttribute('aria-label') ?? n.tagName.toLowerCase()} above its board`);
  }
  return [...problems];

  function* ancestors(el, stop) {
    for (let a = el; a && a !== stop.parentElement; a = a.parentElement) yield a;
  }
}

export const labelsFit = async (page, scope = null) => ({ problems: await page.evaluate(labelSpills, scope) });
