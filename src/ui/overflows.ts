import { useEffect, useState } from 'react';

/** A scroll region is a tab stop only while its content overflows: one that fits has nothing to scroll. */
export function useOverflows() {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!el) return;
    const fits = () => el.scrollHeight <= el.clientHeight + 1;
    // While the region holds focus it keeps its tab stop: dropping tabIndex under focus would send focus to <body>.
    const update = () => setOver(!fits() || document.activeElement === el);
    const sizes = new ResizeObserver(update);
    // A window or app switch blurs too but leaves the region active, so only a real move away re-checks.
    const left = (e: FocusEvent) => e.target === el && document.activeElement !== el && setOver(!fits());
    // The content can swap its children (a song's mode and view): each new child is watched and each removed one let go.
    const kids = new MutationObserver((log) => {
      for (const m of log) {
        m.addedNodes.forEach((n) => n instanceof Element && sizes.observe(n));
        m.removedNodes.forEach((n) => n instanceof Element && sizes.unobserve(n));
      }
      update();
    });
    [el, ...el.children].forEach((c) => sizes.observe(c));
    kids.observe(el, { childList: true });
    el.addEventListener('focusout', left);
    return () => {
      sizes.disconnect();
      kids.disconnect();
      el.removeEventListener('focusout', left);
    };
  }, [el]);
  return [setEl, over] as const;
}
