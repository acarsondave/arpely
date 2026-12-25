// The doodle wallpaper behind the overview screens leaves label3 at about 4.1:1 over its brightest pixel,
// under AA, so dim text must never sit bare, or behind too thin a fill, on the art. Runs in the page.

/**
 * Text the art pulls under 4.5:1 (against the hushed ink in the title band). Each text's ground is its fills composited over the
 * brightest art pixel (canvas, lamp peak, doodle ink), so a translucent cell is measured, not assumed to cover.
 * The rake strings are left out: brighter than the ink in dark, but hairlines no text line sits on for long.
 */
export function artContrast() {
  const art = document.querySelector('.ambient-doodles');
  if (!art?.checkVisibility()) return [];
  const room = art.closest('.ambient').parentElement;

  // Every colour goes through a 1x1 canvas, so oklab(), color-mix() and light-dark() results all read as sRGB.
  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const rgba = (css) => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = css;
    pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top, ground) => top.slice(0, 3).map((c, i) => c * top[3] + ground[i] * (1 - top[3])).concat(1);
  const lum = (c) => c.slice(0, 3).reduce((s, v, i) => {
    const x = v / 255;
    return s + [0.2126, 0.7152, 0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  }, 0);
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;height:var(--ambient-quiet)';
  room.append(probe);
  // One element per token: re-reading a restyled probe returned the previous colour under reduced motion.
  const token = (name) => {
    const dot = document.createElement('i');
    dot.style.color = `var(${name})`;
    probe.append(dot);
    return rgba(getComputedStyle(dot).color);
  };
  const plain = token('--canvas');
  const pool = token('--ambient-pool');
  const ink = token('--ambient-ink');
  const lamp = over(token('--ambient-lamp'), plain);
  const brightest = over(ink, lamp);
  // Above this line the art is hushed, not gone, so a title there is measured
  // against the hushed ink.
  const hush = parseFloat(getComputedStyle(probe).getPropertyValue('--ambient-hush'));
  if (!(hush >= 0 && hush <= 1)) throw new Error('--ambient-hush must be a number from 0 to 1');
  const hushed = over([...ink.slice(0, 3), ink[3] * hush], lamp);
  const artBox = art.getBoundingClientRect();
  const quiet = artBox.top + probe.getBoundingClientRect().height;
  probe.remove();

  const inside = (r, box, inset = 0) =>
    r.left >= box.left + inset - 1 && r.right <= box.right - inset + 1 && r.top >= box.top + inset - 1 && r.bottom <= box.bottom - inset + 1;
  // The fills between the room and the text, outermost first. A fill counts only where it actually sits under the
  // text; a painted image (the empty-state pool) is opaque only in its core, so it counts as the pool there.
  const fills = (el, r) => {
    const out = [];
    for (let p = el; p && p !== room; p = p.parentElement) {
      const box = p.getBoundingClientRect();
      for (const pseudo of ['::before', null]) {
        const s = getComputedStyle(p, pseudo);
        if (pseudo && s.content === 'none') continue;
        const fill = rgba(s.backgroundColor);
        if (fill[3] && inside(r, box)) out.unshift(fill);
        if (s.backgroundImage !== 'none' && inside(r, box, Math.min(box.width, box.height) * 0.2)) out.unshift(pool);
      }
    }
    return out;
  };

  // checkVisibility() still passes text that an overflow-hidden box clips right out of view (a truncated row's tail).
  // Each axis counts only where that axis clips; a display: contents box has no rect and clips nothing. An absolute
  // or fixed box escapes every clip between it and its containing block, so only that block and its ancestors count.
  const clips = (o) => o === 'hidden' || o === 'clip';
  // Tailwind's translate-*, scale-* and rotate-* set the standalone properties, not transform.
  const holdsFixed = (s) =>
    ['transform', 'translate', 'rotate', 'scale', 'filter', 'backdropFilter', 'perspective'].some((k) => s[k] !== 'none') ||
    s.containerType !== 'normal' || s.contentVisibility === 'auto' ||
    /paint|layout|strict|content/.test(s.contain) || /transform|translate|rotate|scale|filter|perspective/.test(s.willChange);
  /** Whether p is (or sits above) the containing block of a box positioned with `mode`. */
  const containsBox = (mode, s) => {
    if (mode === 'fixed') return holdsFixed(s);
    if (mode === 'absolute') return s.position !== 'static' || holdsFixed(s);
    return true;
  };
  const clippedAway = (el, r) => {
    let mode = getComputedStyle(el).position;
    for (let p = el.parentElement; p && p !== room; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (!containsBox(mode, s)) continue;
      mode = s.position;
      if (!p.getClientRects().length) continue;
      const b = p.getBoundingClientRect();
      if (clips(s.overflowX) && (r.right <= b.left || r.left >= b.right)) return true;
      if (clips(s.overflowY) && (r.bottom <= b.top || r.top >= b.bottom)) return true;
    }
    return false;
  };

  const out = [];
  // A sticky or fixed header stays put while the page scrolls under it, so it can end up over full-strength art.
  const pinned = (el) => {
    for (let p = el; p && p !== room; p = p.parentElement) if (/sticky|fixed/.test(getComputedStyle(p).position)) return true;
    return false;
  };
  const walk = document.createTreeWalker(room, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const el = t.parentElement;
    if (!t.textContent.trim() || !el || el.closest('.ambient')) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    // Rows below the fold, and below the art's box when main scrolls inside a fixed room, scroll up over the art
    // too, and the ground is one worst-case pixel anyway; only unpinned text wholly in the title band gets the hushed art.
    if (!r.width || clippedAway(el, r)) continue;
    const layers = fills(el, r);
    const pen = rgba(getComputedStyle(el).color);
    const onArt = layers.reduce((g, f) => over(f, g), r.bottom <= quiet && !pinned(el) ? hushed : brightest);
    const onPlain = layers.reduce((g, f) => over(f, g), plain);
    const lit = ratio(over(pen, onArt), onArt);
    // Text already under AA on plain ground is the type scale's concern, not the art's.
    if (lit >= 4.5 || ratio(over(pen, onPlain), onPlain) < 4.5) continue;
    out.push(`"${t.textContent.trim().slice(0, 30)}" drops to ${lit.toFixed(2)}:1 on the art at y ${Math.round(r.top)}`);
  }
  return out;
}
