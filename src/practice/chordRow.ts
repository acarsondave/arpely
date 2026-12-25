import { useLayoutEffect, useState, type RefObject } from 'react';

/** How many diagrams of `size` (gap between) fit a row `width` wide, keeping room for a 48px +N chip when some don't. */
export function fitted(count: number, width: number, size: number, gap: number, fallback: number): number {
  if (!width) return Math.min(count, fallback);
  if (count * size + (count - 1) * gap <= width) return count;
  return Math.max(1, Math.floor((width - 48) / (size + gap)));
}

/** A row's width, and whether its content runs past the right edge or has been scrolled past the left. */
export function useRow(ref: RefObject<HTMLElement | null>, dep?: unknown): { width: number; more: boolean; scrolled: boolean } {
  const [state, setState] = useState({ width: 0, more: false, scrolled: false });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const next = { width: el.clientWidth, more: el.scrollWidth - el.scrollLeft - el.clientWidth > 1, scrolled: el.scrollLeft > 1 };
      setState((s) => (s.width === next.width && s.more === next.more && s.scrolled === next.scrolled ? s : next));
    };
    read();
    // The row's content as well as the row: diagrams resizing inside it change what overflows.
    const seen = new ResizeObserver(read);
    seen.observe(el);
    for (const child of el.children) seen.observe(child);
    el.addEventListener('scroll', read, { passive: true });
    return () => {
      seen.disconnect();
      el.removeEventListener('scroll', read);
    };
  }, [ref, dep]);
  return state;
}
