import { browserName, deviceOf } from './device';

/** Where importing can be set up: right `here`, in another `browser` on this computer, or only on a `computer`. */
type Where = 'here' | 'browser' | 'computer';

/** The device comes first: every browser on an iPhone is Safari inside, and another one there would not help. */
export function whereToImport(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): Where {
  if (['phone', 'other'].includes(deviceOf(nav))) return 'computer';
  return browserName(nav) === 'Safari' ? 'browser' : 'here';
}
