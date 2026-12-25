import { isStandalone, platformOf } from './installState';
import { APP_PATHS, fromLegacy, isLegacyPath } from './paths';

/*
 * Where the installed app opens. Safari, and every iOS browser, saves the page the user was on when they
 * tapped Add to Home Screen (or Add to Dock) and reopens that page on every launch, whatever the manifest's
 * start_url says. The install steps live in Settings, so following them there made the home-screen app open in
 * Settings. On those platforms a fresh launch of the installed app starts on Today. Everywhere else the icon
 * opens start_url, so a launch somewhere else is a deliberate deep link (a captured link, a shortcut) and stays.
 * Arpely opens no deep links into the installed app (its reminder notification carries no URL); one that is
 * added later must mark itself here, or an Apple launch will land on Today.
 */

const LAUNCHED = 'arpely.launched';
const SAVES_CURRENT_PAGE = new Set(['ios-safari', 'ios-chrome', 'inapp-ios', 'mac-safari']);

type Launch = { standalone: boolean; freshSession: boolean; savesCurrentPage: boolean };

/** The path to open instead of `path`, or null to stay. A reload in the same session keeps its screen. */
export function launchPath(path: string, { standalone, freshSession, savesCurrentPage }: Launch): string | null {
  if (!standalone || !freshSession || !savesCurrentPage) return null;
  return path === APP_PATHS.today ? null : APP_PATHS.today;
}

/** sessionStorage outlives a reload but not a fresh launch. Blocked storage counts as a reload: never strand a screen. */
function firstLoadOfSession(): boolean {
  try {
    if (sessionStorage.getItem(LAUNCHED)) return false;
    sessionStorage.setItem(LAUNCHED, '1');
    return true;
  } catch {
    return false;
  }
}

/**
 * Settles the address before the first render. A rewrite, not a navigation: an install made with the old /app
 * scope would leave its window for anything outside it.
 */
export function settleLaunchUrl() {
  if (isLegacyPath(location.pathname)) history.replaceState(history.state, '', fromLegacy(location.pathname) + location.search + location.hash);
  const standalone = isStandalone();
  const savesCurrentPage = SAVES_CURRENT_PAGE.has(platformOf(navigator.userAgent, { touchPoints: navigator.maxTouchPoints }));
  const to = launchPath(location.pathname, { standalone, freshSession: standalone && firstLoadOfSession(), savesCurrentPage });
  if (to) history.replaceState(null, '', to);
}
