import { describe, expect, it } from 'vitest';
import { withHeaders } from './headers';
import worker from './index';

const robotsOn = (host: string, status?: number) => withHeaders(new Response('x'), host, status).headers.get('X-Robots-Tag');

it('lets the browser reach the account service, the helper on this computer and the names of videos, and nothing else', () => {
  const csp = withHeaders(new Response('x'), 'arpely.com').headers.get('Content-Security-Policy');
  const connect = csp?.split('; ').find((d) => d.startsWith('connect-src '));
  expect(connect).toBe("connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com http://127.0.0.1:47631 http://127.0.0.1:47632 http://127.0.0.1:47633 https://www.youtube.com/oembed");
});

it('lets a song load the YouTube player, and frames nothing else', () => {
  const csp = withHeaders(new Response('x'), 'arpely.com').headers.get('Content-Security-Policy')?.split('; ');
  expect(csp).toContain("script-src 'self' https://www.youtube.com/iframe_api https://www.youtube.com/s/player/");
  expect(csp).toContain('frame-src https://www.youtube-nocookie.com');
});

it('lets sounds and clips made on the page play', () => {
  const csp = withHeaders(new Response('x'), 'arpely.com').headers.get('Content-Security-Policy')?.split('; ');
  expect(csp).toContain("media-src 'self' blob: data:");
});

describe('search by host', () => {
  it('lets search engines read arpely.com', () => {
    expect(robotsOn('arpely.com')).toBeNull();
    expect(robotsOn('arpely.com', 404)).toBeNull();
  });

  it.each(['arpely-preview.example.workers.dev', 'www.arpely.com', 'arpely.com.example', 'localhost'])('keeps %s out', (host) => {
    expect(robotsOn(host)).toBe('noindex');
  });

  const fetch = worker.fetch as unknown as (r: Request, env: unknown) => Promise<Response>;
  const ASSETS = { fetch: () => Promise.resolve(new Response('page', { headers: { 'Content-Type': 'text/html' } })) };
  const secured = (res: Response) => [res.headers.get('Content-Security-Policy')?.includes("default-src 'self'"), res.headers.get('X-Content-Type-Options')];

  it('serves arpely.com through the Worker open to search, security headers on', async () => {
    const res = await fetch(new Request('https://arpely.com/songs'), { ASSETS });
    expect([res.status, res.headers.get('X-Robots-Tag')]).toEqual([200, null]);
    expect(secured(res)).toEqual([true, 'nosniff']);
  });

  it('moves www to the bare domain, path and query kept', async () => {
    const res = await fetch(new Request('https://www.arpely.com/songs?x=1'), { ASSETS });
    expect([res.status, res.headers.get('Location'), res.headers.get('Cache-Control')]).toEqual([301, 'https://arpely.com/songs?x=1', 'public, max-age=86400']);
    expect(secured(res)).toEqual([true, 'nosniff']);
  });
});
