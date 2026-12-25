// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { launchPath, settleLaunchUrl } from './launch';

const ios = { standalone: true, freshSession: true, savesCurrentPage: true };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';

describe('launchPath: where the installed app opens', () => {
  it('starts a fresh Apple launch on Today, whichever page it was added from', () => {
    expect(launchPath('/settings', ios)).toBe('/');
    expect(launchPath('/songs', ios)).toBe('/');
    expect(launchPath('/', ios)).toBeNull();
  });

  it('leaves a tab, a reload in the same session and a start_url browser where they are', () => {
    expect(launchPath('/settings', { ...ios, standalone: false })).toBeNull();
    expect(launchPath('/settings', { ...ios, freshSession: false })).toBeNull();
    expect(launchPath('/settings', { ...ios, savesCurrentPage: false })).toBeNull();
  });
});

describe('settleLaunchUrl', () => {
  const as = (ua: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
  beforeEach(() => {
    sessionStorage.clear();
    as(IPHONE);
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(display-mode: standalone)' }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    history.replaceState(null, '', '/');
  });

  it('moves the first load of a home-screen session to Today and keeps a later reload on its screen', () => {
    history.replaceState(null, '', '/app/settings?tab=install');
    settleLaunchUrl();
    expect(location.pathname + location.search).toBe('/');

    history.replaceState(null, '', '/settings');
    settleLaunchUrl();
    expect(location.pathname).toBe('/settings');
  });

  it('keeps the screen on Android, where the icon opens start_url, and when storage is blocked', () => {
    history.replaceState(null, '', '/songs');
    as(ANDROID);
    settleLaunchUrl();
    expect(location.pathname).toBe('/songs');

    as(IPHONE);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    settleLaunchUrl();
    expect(location.pathname).toBe('/songs');
  });

  it('still maps an old /app address in a tab and leaves it there', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    history.replaceState(null, '', '/app/songs?x=1');
    settleLaunchUrl();
    expect(location.pathname + location.search).toBe('/songs?x=1');
  });
});
