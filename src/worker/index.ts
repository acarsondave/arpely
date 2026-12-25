import { APP_PATHS, appRouteOf, isFilePath, type RouteId } from '../app/paths';
import { PUBLIC_HOST, withHeaders } from './headers';

// Serves the built app. Every page is the app: a screen's path gets the app's HTML with that screen's
// own title, description and canonical (scripts/seo.ts writes one file per screen), old /app addresses included;
// any other path without a file extension gets the app with a real 404 status, where the app draws its
// not-found page; everything else is a static file. Every response carries the headers in headers.ts. The folders
// in its DIRECT list never reach the Worker, missing files included; the build's _headers file covers them.

interface Env {
  ASSETS: Fetcher;
}

const SHELL = '/index.html';

/** The HTML file behind an app screen's path, or null for a path the app doesn't have. */
function pageFile(pathname: string): string | null {
  const id = appRouteOf(pathname);
  if (!id) return null;
  return id === 'today' ? SHELL : `/${id}.html`;
}

/** The screen a built page file belongs to (`/songs.html`, `/index.html`), so that file has no second address. */
function screenOfFile(pathname: string): RouteId | null {
  if (pathname === SHELL) return 'today';
  const id = /^\/([a-z]+)\.html$/.exec(pathname)?.[1];
  return id && Object.hasOwn(APP_PATHS, id) ? (id as RouteId) : null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const decorate = (res: Response, status?: number) => withHeaders(res, url.hostname, status);

    // One address for the site: www moves to the bare domain, path and query kept.
    if (url.hostname === `www.${PUBLIC_HOST}`) {
      const out = decorate(Response.redirect(`https://${PUBLIC_HOST}${pathname}${url.search}`, 301));
      out.headers.set('Cache-Control', 'public, max-age=86400');
      return out;
    }

    // Not a 404: a link to the file still lands on its screen. The service worker caches the shell as `/`.
    const screen = screenOfFile(pathname);
    if (screen) {
      const out = decorate(Response.redirect(new URL(APP_PATHS[screen] + url.search, url).toString(), 301));
      // A day, not forever: a 301 with no Cache-Control can be kept indefinitely, and the preview's paths may still move.
      out.headers.set('Cache-Control', 'public, max-age=86400');
      return out;
    }

    const page = pageFile(pathname);
    if (page) return decorate(await env.ASSETS.fetch(new Request(new URL(page, url), request)));

    const res = await env.ASSETS.fetch(request);
    if (res.status === 404 && !isFilePath(pathname)) {
      // The app draws its own not-found page, and the status stays honest for crawlers and link checkers.
      // Without the client's conditional headers: a revalidated 404 sends the shell's ETag, and the
      // 304 that earns would leave this 404 with no body, so the not-found page would come up blank.
      return decorate(await env.ASSETS.fetch(new Request(new URL(SHELL, url), { method: request.method })), 404);
    }
    return decorate(res);
  },
} satisfies ExportedHandler<Env>;
