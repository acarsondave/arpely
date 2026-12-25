import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import { CalendarCheck, ChartLineUp, FilmStrip, FrameCorners, GearSix, Guitar, Info, Lightning, MusicNotes, TunerNeedle, type Icon } from '../ui/icons';
import { APP_PATHS, normalizePath, type RouteId } from './paths';

// Six flat routes under /app need a path match and pushState, nothing more: no params, no nesting,
// no loaders. A router library would be the biggest dependency in the shell for that (docs/DECISIONS.md).

export type { RouteId };

export type Route = {
  id: RouteId;
  path: string;
  title: string;
  /** Desktop shortcut, as printed on the keycap. */
  key: string;
  Icon: Icon;
  /** Drill, chart and tuner keep the desktop nav collapsed to its icon rail. */
  immersive: boolean;
  /** The nav place a page without its own entry sits under, lit while it is open. */
  under?: RouteId;
};

export const ROUTES: Record<RouteId, Route> = {
  today: { id: 'today', path: APP_PATHS.today, title: 'Today', key: '1', Icon: CalendarCheck, immersive: false },
  practice: { id: 'practice', path: APP_PATHS.practice, title: 'Practice', key: '2', Icon: Guitar, immersive: false },
  room: { id: 'room', path: APP_PATHS.room, title: 'Practice', key: '', Icon: Guitar, immersive: false, under: 'practice' },
  songs: { id: 'songs', path: APP_PATHS.songs, title: 'Songs', key: '3', Icon: MusicNotes, immersive: false },
  progress: { id: 'progress', path: APP_PATHS.progress, title: 'Progress', key: '4', Icon: ChartLineUp, immersive: false },
  settings: { id: 'settings', path: APP_PATHS.settings, title: 'Settings', key: '5', Icon: GearSix, immersive: false },
  tuner: { id: 'tuner', path: APP_PATHS.tuner, title: 'Tuner', key: 'T', Icon: TunerNeedle, immersive: true },
  drills: { id: 'drills', path: APP_PATHS.drills, title: 'Any drill', key: '', /* no shortcut: it's a Today tile, not a nav place */ Icon: Lightning, immersive: true },
  technique: { id: 'technique', path: APP_PATHS.technique, title: 'Technique check', key: '', /* a Today tile too */ Icon: FrameCorners, immersive: true },
  footage: { id: 'footage', path: APP_PATHS.footage, title: 'Footage', key: '', Icon: FilmStrip, immersive: false, under: 'progress' },
  privacy: { id: 'privacy', path: APP_PATHS.privacy, title: 'Privacy', key: '', Icon: Info, immersive: false, under: 'settings' },
  terms: { id: 'terms', path: APP_PATHS.terms, title: 'Terms', key: '', Icon: Info, immersive: false, under: 'settings' },
  contact: { id: 'contact', path: APP_PATHS.contact, title: 'Contact', key: '', Icon: Info, immersive: false, under: 'settings' },
};

/** Desktop sidebar order (and keys 1-5). Tuner is pinned at the foot of the nav instead. */
export const DESK_NAV: readonly Route[] = [ROUTES.today, ROUTES.practice, ROUTES.songs, ROUTES.progress, ROUTES.settings];
/** Phone tab bar. Practice starts from Today and Settings sits behind the gear, as designed. */
export const PHONE_TABS: readonly Route[] = [ROUTES.today, ROUTES.songs, ROUTES.progress, ROUTES.tuner];

/** The route for a pathname, or null for a path the app doesn't have. */
export function matchRoute(pathname: string): Route | null {
  const path = normalizePath(pathname);
  return Object.values(ROUTES).find((r) => r.path === path) ?? null;
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Calls `listener` on every in-app navigation and Back/Forward. */
export function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => location.pathname);
}

/** The query string, so a step inside a page (the drill picked in Any drill) has its own history entry. */
export function useSearch(): string {
  return useSyncExternalStore(subscribe, () => location.search);
}

/** Did the page that pushed this entry mark it? Setup's sign-in sets `{ setup: true }`, Settings' Legal links `{ settings: true }`. */
export const cameFrom = (flag: string) => !!(history.state as Record<string, unknown> | null)?.[flag];
/** Back to that page, else to `to` in place, so a page reached from a link or a reload never sends Back out of the app. */
export const backOr = (flag: string, to: string = APP_PATHS.today) => (cameFrom(flag) ? history.back() : navigate(to, { replace: true }));

/**
 * `replace` for a page that hands the visit on (Practice with no session): Back must not land on it again.
 * `state` rides on the new history entry, so the page can tell later how it was reached.
 */
export function navigate(path: string, { replace = false, state = null }: { replace?: boolean; state?: object | null } = {}) {
  if (path === location.pathname + location.search) return;
  if (replace) history.replaceState(state, '', path);
  else history.pushState(state, '', path);
  notify();
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string };

/** A real link (open in new tab, copy address keep working) that navigates in place on a plain click. */
export function Link({ to, onClick, ...rest }: LinkProps) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={to} onClick={handle} {...rest} />;
}
