/**
 * The one host search engines may index. By address, not by a setting: every other host, the preview included,
 * stays out of search whatever is configured or deployed there. docs/SEO.md covers
 * the public build.
 */
export const PUBLIC_HOST = 'arpely.com';

/** Where accounts and sync live: Firebase Auth, its token refresh, and Firestore (src/account/session.ts). Everything else is ours. */
const ACCOUNT_HOSTS = ['identitytoolkit', 'securetoken', 'firestore'].map((api) => `https://${api}.googleapis.com`).join(' ');

/** Songs play their recording through YouTube's IFrame API (src/songs/player.tsx): its loader, the script that loads, and the player's frame. */
const YOUTUBE_SCRIPTS = 'https://www.youtube.com/iframe_api https://www.youtube.com/s/player/';

/** The import helper, a program on the reader's own computer (src/imports/link.ts): one of three ports, whichever was free. */
const HELPER = [47631, 47632, 47633].map((port) => `http://127.0.0.1:${port}`).join(' ');

const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    `default-src 'self'; script-src 'self' ${YOUTUBE_SCRIPTS}; frame-src https://www.youtube-nocookie.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://i.ytimg.com; media-src 'self' blob: data:; connect-src 'self' ${ACCOUNT_HOSTS} ${HELPER} https://www.youtube.com/oembed; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'microphone=(self), camera=(self), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

/**
 * Folders served without the Worker (`run_worker_first` in wrangler.jsonc). They are nearly every file of the
 * offline copy, and each one through the Worker counts against its daily requests.
 */
export const DIRECT = ['/assets/*', '/coach/*', '/app/icons/*'];

/**
 * The build's `_headers` file (vite.config.ts): what withHeaders sends, for the folders the Worker never sees.
 * No long Cache-Control, hashed names or not: these rules cover 404s too, so a file asked for in the middle of a
 * deploy would stay missing in that browser for a year. Once installed, the service worker
 * keeps the files; until then the browser rechecks each one, which costs a round trip and no download.
 */
export function headersFile(): string {
  const headers = Object.entries({ ...SECURITY_HEADERS, 'X-Robots-Tag': 'noindex' }).map(([k, v]) => `  ${k}: ${v}`);
  const rules = DIRECT.map((path) => [path, ...headers].join('\n'));
  // Cloudflare applies rules with a host after the ones without, so this takes noindex off on the public host only.
  return [...rules, `https://${PUBLIC_HOST}/*\n  ! X-Robots-Tag`].join('\n\n') + '\n';
}

/** The response as this host sends it: the security headers, and out of search anywhere but arpely.com. */
export function withHeaders(res: Response, hostname: string, status = res.status): Response {
  const out = new Response(res.body, { status, statusText: status === res.status ? res.statusText : '', headers: res.headers });
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  if (hostname !== PUBLIC_HOST) out.headers.set('X-Robots-Tag', 'noindex');
  return out;
}
