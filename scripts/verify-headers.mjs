// A verify check: titles and section heads line up with the content under them.

/** Header insets from the content edge. */
const HEAD_INSET = {
  phone: 16, // frames.tsx RoutineHead: `mx-4 pl-4` over `mx-4` groups, so section text sits on the row text
  desk: 4, // desk-frame.tsx: `pl-1` over the routine card
};

/** Runs in the page: left edges of the page title, nav row, section heads and in-card heads against the page column. */
function headerEdges({ shell, inset }) {
  const textLeft = (el) => {
    const r = document.createRange();
    r.selectNodeContents(el.querySelector(':scope > button') ?? el); // A title that is a button: its words, not its hover padding.
    const rs = [...r.getClientRects()].filter((x) => x.width > 0);
    return rs.length ? Math.min(...rs.map((x) => x.left)) : null;
  };
  const isSurface = (el) => {
    const s = getComputedStyle(el);
    return s.backgroundColor !== 'rgba(0, 0, 0, 0)' && parseFloat(s.borderTopLeftRadius) >= 12;
  };
  const surfaceOf = (el) => {
    for (let p = el.parentElement; p && p.tagName !== 'MAIN'; p = p.parentElement) if (isSurface(p)) return p;
    return null;
  };
  const inSurface = (el) => !!surfaceOf(el);
  const padLeft = (el) => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft) + parseFloat(getComputedStyle(el).borderLeftWidth);
  // Centred headings (empty states, drill titles) have no left edge to share.
  const centred = (h) => {
    const p = h.parentElement && getComputedStyle(h.parentElement);
    return getComputedStyle(h).textAlign === 'center' || (p?.display.includes('flex') && p.flexDirection === 'column' && p.alignItems === 'center');
  };
  // Only the top layer counts: a page under an open modal (first-run setup) is inert and covered,
  // and its cards can sit anywhere while the modal lays out over it.
  if ([...document.querySelectorAll('[aria-modal=true]')].some((d) => d.checkVisibility())) return [];
  const mains = [...document.querySelectorAll('main')].filter((m) => m.checkVisibility() && !m.closest('[role=dialog]'));
  const out = [];
  for (const main of mains) {
    const title = [...main.querySelectorAll('h1, h2, h3')].find((h) => h.checkVisibility() && !h.closest('[role=dialog], aside, nav'));
    if (!title) continue;
    // The page column: the content box of the first block around the title that sets a max width
    // (ReadingWidth, a centred empty Today) or holds more than the header (the phone scroll area).
    // A plain header is never its own column, or a header that drifts would measure against itself.
    let col = title.parentElement;
    while (col && col !== main && getComputedStyle(col).maxWidth === 'none' && (col.tagName === 'HEADER' || [...col.children].filter((c) => c.checkVisibility()).length < 2)) col = col.parentElement;
    // <main> has no padding: when no narrower column wraps the title, the column is main's widest padded content child.
    const column = padLeft(!col || col === main ? ([...main.children].filter((c) => c.tagName !== 'HEADER' && c.checkVisibility()).sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0] ?? main) : col);
    // Content edge: the leftmost card or group; a screen with none (empty states, the tuner) uses the column.
    const surfaces = [...main.querySelectorAll('*')].filter((el) => el.checkVisibility() && isSurface(el) && !inSurface(el) && !el.matches('button, a, input, [role=button]') && !el.closest('[role=dialog], aside, nav') && el.getBoundingClientRect().width > main.clientWidth * 0.3);
    const edge = surfaces.length ? Math.min(...surfaces.map((el) => el.getBoundingClientRect().left)) : column;
    // Side-by-side cards (desktop Account): a head over the right-hand one lines up with that card, not the page's first.
    const columnOf = (h) => {
      const own = surfaces.find((el) => h.closest('section')?.contains(el))?.getBoundingClientRect();
      const beside = own && surfaces.some((el) => {
        const r = el.getBoundingClientRect();
        return r.right <= own.left && r.top < own.bottom && r.bottom > own.top;
      });
      return beside ? own.left : edge;
    };
    // A title after a back control (DeskSong, Footage) sits past the chevron by design.
    const backed = (h) => {
      const back = h.closest('header')?.querySelector('a, button');
      return !!back && !!(back.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING);
    };
    const heads = [...main.querySelectorAll('h1, h2, h3')].filter((h) => h.checkVisibility() && h.textContent.trim() && !h.closest('[role=dialog], aside, nav') && !centred(h) && !backed(h));
    for (const h of heads) {
      const x = textLeft(h);
      const card = surfaceOf(h);
      // A head inside a card sits on the card's inner padding edge.
      const want = card ? padLeft(card) : h.tagName === 'H1' ? edge : columnOf(h) + inset;
      const what = card ? 'card padding edge' : 'content edge';
      if (x != null && Math.abs(x - want) > 1) out.push(`${h.tagName.toLowerCase()} "${h.textContent.trim().slice(0, 24)}" starts at x=${Math.round(x)}, ${what} wants ${Math.round(want)}`);
    }
    // The phone nav row (back link, utilities) sits above the large title in main's sticky header (PhoneShell marks
    // it); its content box shares the edge. main's previous sibling is the full-bleed ambient layer, not the row.
    const row = shell === 'phone' ? main.querySelector(':scope > header > [data-nav-row]') : null;
    if (row && row.checkVisibility()) {
      const x = row.getBoundingClientRect().left + parseFloat(getComputedStyle(row).paddingLeft);
      if (Math.abs(x - edge) > 1) out.push(`nav row starts at x=${Math.round(x)}, content edge ${Math.round(edge)}`);
    }
  }
  return out;
}

/** Check 3: page titles, the nav row and section heads line up with the content's left edge. */
export async function headersAligned(page, shell) {
  return { problems: await page.evaluate(headerEdges, { shell, inset: HEAD_INSET[shell] }) };
}
