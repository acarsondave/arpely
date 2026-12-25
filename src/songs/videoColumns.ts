import { useLayoutEffect, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';

/**
 * The sideways song screen's column template while a video shows. The video is sized by the body's height, so in an
 * even half it left a band beside it: the left column takes the video's width instead, never more than half.
 * Returns a style for the body (the ref) and for any grid that must line up with it (the header).
 */
export function useVideoColumns(on: boolean) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [cols, setCols] = useState<string>();
  // Layout effect: the first measure lands before paint, so the even halves never flash before the video's width.
  useLayoutEffect(() => {
    if (!el || !on) return;
    const fit = () => {
      const s = getComputedStyle(el);
      const h = el.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
      const w = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      // Fractional px on purpose: a floored track squeezes the h-full video off 16:9 by a pixel.
      setCols(`${Math.min((h * 16) / 9, (w - parseFloat(s.columnGap)) / 2)}px minmax(0, 1fr)`);
    };
    fit();
    // Observer callbacks run after layout and before paint, but a plain state update renders a frame later. The header
    // can grow after a resize (the short-phone re-render wraps the title), and the old template painted a frame.
    const sizes = new ResizeObserver(() => flushSync(fit));
    sizes.observe(el);
    return () => {
      sizes.disconnect();
      // A template measured at another size must not show for a frame when the video comes back.
      setCols(undefined);
    };
  }, [el, on]);
  const style: CSSProperties | undefined = on && cols ? { gridTemplateColumns: cols } : undefined;
  return [setEl, style] as const;
}
