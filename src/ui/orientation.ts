import { BP, useMedia } from './media';

/** A phone held upright. Tablets and desktops never get the tab's rotate prompt. */
export const usePortraitPhone = () => useMedia(`(max-width: ${BP.tablet - 1}px) and (orientation: portrait)`);
/** A phone on its side: too short for the stacked song screen, so the tab view gets its own compact layout. */
export const useSidewaysPhone = () => useMedia(`(width < ${BP.desktop}px) and (orientation: landscape) and (max-height: ${BP.sideways}px)`);
/** The lowest of those, as `flat-phone:` in styles.css: 568x320, a 360px-high Android, or an iPhone whose browser bar takes the height. */
export const useFlatPhone = () => useMedia(`(width < ${BP.desktop}px) and (orientation: landscape) and (max-height: ${BP.flat}px)`);
