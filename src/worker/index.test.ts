import { describe, expect, it } from 'vitest';
import worker from './index';

const FILES: Record<string, string> = {
  '/index.html': '<!doctype html><title>Today</title>',
  '/songs.html': '<!doctype html><title>Songs</title>',
  '/settings.html': '<!doctype html><title>Settings</title>',
  '/privacy.html': '<!doctype html><title>Privacy</title>',
  '/og.png': 'png',
  '/robots.txt': 'User-agent: *',
};

const ETAG = '"v1"';

/** The static assets binding: serves FILES with an ETag, 304 to a matching If-None-Match, 404 for anything else. */
const ASSETS = {
  fetch: async (input: Request | string) => {
    const req = typeof input === 'string' ? new Request(input) : input;
    const body = FILES[new URL(req.url).pathname];
    if (body === undefined) return new Response('Not found', { status: 404 });
    if (req.headers.get('If-None-Match') === ETAG) return new Response(null, { status: 304, headers: { ETag: ETAG } });
    return new Response(body, { status: 200, headers: { ETag: ETAG } });
  },
};

async function get(path: string, headers: HeadersInit = {}) {
  const fetch = worker.fetch as unknown as (r: Request, env: unknown) => Promise<Response>;
  const res = await fetch(new Request(`https://preview.example${path}`, { headers }), { ASSETS });
  return { status: res.status, location: res.headers.get('Location'), robots: res.headers.get('X-Robots-Tag'), body: await res.text(), cache: res.headers.get('Cache-Control') };
}

describe('preview Worker routing', () => {
  it.each([
    ['/', 200, 'Today'],
    ['/songs', 200, 'Songs'],
    ['/songs/', 200, 'Songs'],
    ['/settings', 200, 'Settings'],
    ['/privacy', 200, 'Privacy'],
    // Old addresses from before the app moved to the root open the same screen.
    ['/app', 200, 'Today'],
    ['/app/', 200, 'Today'],
    ['/app/songs', 200, 'Songs'],
    ['/nope', 404, 'Today'],
    ['/app/nope', 404, 'Today'],
    // `//songs` would be another origin to the app's address rewrite.
    ['/app//songs', 200, 'Songs'],
  ])('%s answers %i with the app, titled %s', async (path, status, title) => {
    const res = await get(path);
    expect([res.status, res.body]).toEqual([status, `<!doctype html><title>${title}</title>`]);
  });

  it.each([
    ['/robots.txt', 200, 'User-agent: *'],
    ['/og.png', 200, 'png'],
    ['/nope.png', 404, 'Not found'],
  ])('serves the file %s as it is (%i)', async (path, status, body) => {
    const res = await get(path);
    expect([res.status, res.body]).toEqual([status, body]);
  });

  // One address per page: the built file names send you to the screen's path.
  it.each([
    ['/index.html', 'https://preview.example/'],
    ['/songs.html', 'https://preview.example/songs'],
    ['/privacy.html?x=1', 'https://preview.example/privacy?x=1'],
  ])('moves the page file %s to %s', async (path, to) => {
    const res = await get(path);
    expect([res.status, res.location, res.cache]).toEqual([301, to, 'public, max-age=86400']);
  });

  it('still draws the not-found page when the browser revalidates it', async () => {
    const res = await get('/nope', { 'If-None-Match': ETAG });
    expect(res.status).toBe(404);
    expect(res.body).toContain('<title>Today</title>');
  });

  it.each(['/', '/songs', '/app/songs', '/nope', '/nope.png', '/og.png', '/robots.txt'])(
    'keeps %s out of search engines',
    async (path) => {
      expect((await get(path)).robots).toBe('noindex');
    },
  );
});
