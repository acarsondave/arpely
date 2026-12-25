import { useSyncExternalStore } from 'react';

/** Layout breakpoints (docs/DESIGN.md §4, §10): phone and tablet < 1024 · desktop ≥ 1024, icon rail below 1280 · wide ≥ 1440 · extra wide ≥ 1800 · short phone ≤ 600 high. Below slim, seven 44px buttons don't fit a row; below roomy, a 40px question crowds its count. styles.css and tokens.css repeat these by hand. */
export const BP = { narrow: 360, slim: 375, roomy: 400, tablet: 600, desktop: 1024, fullNav: 1280, wide: 1440, xwide: 1800, short: 600, low: 720, tallDesk: 860, sideways: 500, flat: 370 } as const;

/** Subscribes to one media query. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const q = matchMedia(query);
      q.addEventListener('change', onChange);
      return () => q.removeEventListener('change', onChange);
    },
    () => matchMedia(query).matches,
  );
}

/** ≥1024: DeskShell replaces the phone tab bar. Tablets stay on the phone layout. */
export const useDesktop = () => useMedia(`(min-width: ${BP.desktop}px)`);
/** ≥1280: the sidebar shows labels; below, it is a 72px icon rail. */
export const useFullNav = () => useMedia(`(min-width: ${BP.fullNav}px)`);
/** A phone screen too short for the full-size rest ring (320 × 568 and the like). */
export const useShortPhone = () => useMedia(`(max-height: ${BP.short}px)`);
/** A phone under 720 tall (SE-sized): a drill's shape shrinks so the metronome row above the actions fits. */
export const useLowPhone = () => useMedia(`(width < ${BP.desktop}px) and (max-height: ${BP.low}px)`);
/** Under 360 wide (320 phones): a row of six touch targets would drop below 44px each. */
export const useNarrowPhone = () => useMedia(`(max-width: ${BP.narrow - 1}px)`);
/** A desktop window tall enough for the riff drill's large staff and fretboard. */
export const useTallDesk = () => useMedia(`(min-height: ${BP.tallDesk}px)`);
/** The OS asks for less motion: what would animate steps or shows its end state instead. */
export const useReducedMotion = () => useMedia('(prefers-reduced-motion: reduce)');

/**
 * A motion token (--dur-*, --ease-*) from styles.css, for motion that runs in script (WAAPI, NumberFlow).
 * Throws on a missing or malformed token: a typo would otherwise make the motion silently instant.
 */
export function motionTiming(duration: string, easing = '--ease-out', from: Element = document.documentElement) {
  const css = getComputedStyle(from);
  const dur = css.getPropertyValue(duration).trim();
  const ease = css.getPropertyValue(easing).trim();
  const m = /^([\d.]+)(ms|s)$/.exec(dur);
  if (!m || !ease) throw new Error(`motion token ${duration} (${dur || 'missing'}) or ${easing} (${ease || 'missing'}) is not usable`);
  return { duration: Number(m[1]) * (m[2] === 's' ? 1000 : 1), easing: ease };
}

/** How far past the desktop floor the window is, for the few big shapes (rest ring, chord cues) that scale by step rather than clamp(). */
export function useDeskStep(): 0 | 1 | 2 | 3 {
  const full = useFullNav();
  const wide = useMedia(`(min-width: ${BP.wide}px)`);
  const xwide = useMedia(`(min-width: ${BP.xwide}px)`);
  return xwide ? 3 : wide ? 2 : full ? 1 : 0;
}

const subscribeOnline = (cb: () => void) => {
  addEventListener('online', cb);
  addEventListener('offline', cb);
  return () => {
    removeEventListener('online', cb);
    removeEventListener('offline', cb);
  };
};
/** Whether the browser reports a network; re-renders when it changes. */
export const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine);
