import { useLayoutEffect, useRef } from 'react';
import { motionTiming } from './media';

/**
 * Plays an overlay's exit without its callers having to keep it mounted. Rendered as the first child of
 * the overlay's root: React runs this cleanup while the root is still on the page, so the root is copied
 * as it looks right then, and once the commit has really removed it the copy fades out in its place.
 * The copy is inert and hidden from assistive tech; the real overlay (and its focus return) is already gone.
 * The exit is not interruptible: reopening during it starts a fresh overlay over the fading copy, which at
 * --dur-fast reads as one motion.
 */
export function ExitGhost() {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const root = ref.current?.parentElement;
    if (!root) return;
    return () => leave(root);
  }, []);
  return <span ref={ref} hidden />;
}

/** What the copy must not carry: it would be found as a dialog or menu, take an id, or act on its own. */
const STRIP = ['id', 'role', 'aria-modal', 'data-focus-container', 'data-verify-from', 'name', 'autoplay'];

/** Copies a closing overlay's root and plays its exit on the copy. Exported for its test. */
export function leave(root: HTMLElement) {
  const panel = root.querySelector<HTMLElement>('[data-focus-container]');
  // A sheet dragged off screen, or a menu whose anchor scrolled away, has already left; nothing to play.
  if (!panel || typeof panel.animate !== 'function' || panel.dataset.gone !== undefined) return;
  const scrim = root.querySelector<HTMLElement>('.scrim');
  const css = getComputedStyle(panel);
  // The way out is the way in: each overlay class sets --exit to its @starting-style offset (styles.css).
  const away = css.getPropertyValue('--exit').trim();
  if (!away) throw new Error(`overlay panel "${panel.className}" has no --exit; give its class one in styles.css`);
  const timing: KeyframeAnimationOptions = { ...motionTiming('--exit-dur', '--ease-out', panel), fill: 'forwards' };
  const from = { transform: css.transform, opacity: css.opacity, scrim: scrim ? getComputedStyle(scrim).opacity : '0' };
  const scrolled = [...root.querySelectorAll<HTMLElement>('*')].flatMap((el, i) => (el.scrollTop > 0 ? [[i, el.scrollTop] as const] : []));
  const ghost = root.cloneNode(true) as HTMLElement;
  // A cloned canvas comes up blank: paint each with the original's pixels while those are still drawn.
  // (A WebGL canvas without preserveDrawingBuffer still copies blank; no overlay draws one.)
  // Shadow roots aren't cloned either; no overlay holds one.
  const canvases = root.querySelectorAll('canvas');
  ghost.querySelectorAll('canvas').forEach((c, i) => {
    const src = canvases[i];
    if (src && src.width > 0 && src.height > 0) c.getContext('2d')?.drawImage(src, 0, 0);
  });

  queueMicrotask(() => {
    // Still on the page: the effect re-ran (StrictMode's double run), nothing is leaving.
    if (root.isConnected) return;
    const ghostPanel = ghost.querySelector<HTMLElement>('[data-focus-container]');
    const ghostScrim = ghost.querySelector<HTMLElement>('.scrim');
    ghost.classList.add('ghost');
    ghost.setAttribute('inert', '');
    ghost.setAttribute('aria-hidden', 'true');
    for (const el of [ghost, ...ghost.querySelectorAll('*')]) {
      for (const name of STRIP) el.removeAttribute(name);
    }
    document.body.append(ghost);
    const all = ghost.querySelectorAll<HTMLElement>('*');
    for (const [i, top] of scrolled) {
      const el = all[i];
      if (el) el.scrollTop = top;
    }

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const runs = [
      ghostPanel?.animate([{ transform: from.transform, opacity: from.opacity }, { transform: reduce ? from.transform : away, opacity: 0 }], timing),
      ghostScrim?.animate([{ opacity: from.scrim }, { opacity: 0 }], timing),
    ].filter((a) => a !== undefined);
    void Promise.allSettled(runs.map((a) => a.finished)).then(() => ghost.remove());
  });
}
