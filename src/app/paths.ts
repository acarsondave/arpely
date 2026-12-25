// The app's URLs, shared by the client router and the Worker (which must not pull in React).

export const APP_PATHS = {
  today: '/',
  practice: '/practice',
  room: '/practice/free',
  songs: '/songs',
  progress: '/progress',
  settings: '/settings',
  tuner: '/tuner',
  drills: '/drills',
  technique: '/technique',
  footage: '/footage',
  privacy: '/privacy',
  terms: '/terms',
  contact: '/contact',
} as const;

export type RouteId = keyof typeof APP_PATHS;

/** A path that names a file (`/sw.js`, `/songs.html`) rather than a screen. Built into the service worker too (vite.config.ts). */
export const FILE_PATH = /\.[a-z0-9]+$/; // Callers lowercase the path first; sw.ts does the same.
export const isFilePath = (pathname: string) => FILE_PATH.test(pathname.toLowerCase());

/** `/songs/` and `/songs` are the same page. */
export const normalizePath = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname);

/** Where the app lived before it moved to the root. Installs, bookmarks and phone-test links still open it. */
const LEGACY_BASE = '/app';

export const isLegacyPath = (pathname: string) => pathname === LEGACY_BASE || pathname.startsWith(`${LEGACY_BASE}/`);

/**
 * `/app/songs` is `/songs` and `/app` is `/`; any other path comes back as it is. Leading slashes collapse:
 * `//x` would be another origin to history.replaceState.
 */
export const fromLegacy = (pathname: string) =>
  isLegacyPath(pathname) ? `/${pathname.slice(LEGACY_BASE.length).replace(/^\/+/, '')}` : pathname;

const KNOWN = new Map<string, RouteId>(Object.entries(APP_PATHS).map(([id, path]) => [path, id as RouteId]));

/** The route a path opens, old /app spellings included, or null. */
export const appRouteOf = (pathname: string): RouteId | null => KNOWN.get(normalizePath(fromLegacy(pathname))) ?? null;
