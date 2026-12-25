// How a control looks, for the focus check (verify-focus.mjs).

/**
 * Runs in the page. How an element and its close family look: the ring can sit on the control, on a
 * wrapper that draws it (`.has-select`, `.row-split`) or on a child (`.day-cell > span`), and a menu
 * row may show focus as a fill instead of a ring.
 */
export function lookOf(el) {
  // A colour with no alpha draws nothing, so a transparent outline or shadow is no ring at all.
  const clear = (c) => c === 'transparent' || /^rgba\(.*,\s*0(\.0+)?\)$|\/\s*0(\.0+)?\)$/.test(c);
  const shadows = (v) =>
    v
      .split(/,(?![^(]*\))/)
      .filter((one) => !clear((/(?:rgba?|hsla?|oklab|oklch|lab|lch|color)\([^)]*\)|transparent/.exec(one) ?? [''])[0]))
      .join(',') || 'none';
  const family = [el, el.parentElement, el.parentElement?.parentElement, ...el.children].filter(Boolean);
  return family
    .map((n) => {
      const s = getComputedStyle(n);
      const ring = s.outlineStyle === 'none' || parseFloat(s.outlineWidth) === 0 || clear(s.outlineColor) ? 'none' : `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`;
      return `${ring}|${shadows(s.boxShadow)}|${s.backgroundColor}|${s.borderColor}`;
    })
    .join('/');
}
