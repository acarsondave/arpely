import { afterEach, describe, expect, it, vi } from 'vitest';
import { platformOf } from './installState';

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36',
  androidWebView: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0',
  winFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:143.0) Gecko/20100101 Firefox/143.0',
  macFirefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:143.0) Gecko/20100101 Firefox/143.0',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
};

describe('platformOf', () => {
  it('tells the iOS browsers apart, and an iPad by its touch points behind a Mac UA', () => {
    expect(platformOf(UA.iphone)).toBe('ios-safari');
    expect(platformOf(UA.iphoneChrome)).toBe('ios-chrome');
    expect(platformOf(UA.iphoneInstagram)).toBe('inapp-ios');
    expect(platformOf(UA.mac, { touchPoints: 5 })).toBe('ios-safari');
    expect(platformOf(UA.mac)).toBe('mac-safari');
  });

  it('uses the one-tap offer on Android when there is one, else the menu steps', () => {
    expect(platformOf(UA.android, { prompt: true })).toBe('android');
    expect(platformOf(UA.android)).toBe('android-menu');
    expect(platformOf(UA.androidWebView)).toBe('inapp-android');
    expect(platformOf(UA.androidFirefox)).toBe('android-firefox');
  });

  it('places desktop Firefox and Chrome, and says installed over everything', () => {
    expect(platformOf(UA.winFirefox)).toBe('firefox-win');
    expect(platformOf(UA.macFirefox)).toBe('firefox-mac');
    expect(platformOf(UA.macChrome, { prompt: true })).toBe('chrome');
    expect(platformOf(UA.iphone, { installed: true })).toBe('installed');
  });
});

describe('arpely_handoff cookie', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  /** A one-cookie jar: enough for set, read and Max-Age=0 delete. */
  function jar() {
    let value = '';
    vi.stubGlobal('location', { protocol: 'https:' });
    vi.stubGlobal('document', {
      get cookie() {
        return value;
      },
      set cookie(c: string) {
        const [pair, ...attrs] = c.split('; ');
        value = attrs.includes('Max-Age=0') ? '' : (pair ?? '');
        if (attrs.includes('Max-Age=0')) return;
        expect(attrs).toEqual(expect.arrayContaining(['Max-Age=604800', 'Path=/', 'SameSite=Lax', 'Secure']));
      },
    });
    return () => value;
  }

  it('carries setup answers across, once, then deletes itself', async () => {
    const read = jar();
    const m = await import('./installState');
    m.writeHandoff({ status: 'open', step: 2, chords: ['G', 'C'], heard: ['D'], module: 3, mic: true });
    expect(read().length).toBeLessThan(1024);
    expect(m.takeHandoff()).toEqual({ chords: ['G', 'C'], heard: ['D'], module: 3, mic: true });
    expect(read()).toBe('');
    // A second read on the same page gets the same answer, not a missing cookie.
    expect(m.takeHandoff()).toEqual({ chords: ['G', 'C'], heard: ['D'], module: 3, mic: true });
  });

  it('carries names past Latin-1 without throwing', async () => {
    jar();
    const m = await import('./installState');
    m.writeHandoff({ status: 'open', step: 1, chords: ['F♯m'], heard: [], module: null, mic: false });
    expect(m.takeHandoff()?.chords).toEqual(['F♯m']);
  });

  it('ignores a cookie it cannot trust', async () => {
    jar();
    document.cookie = `arpely_handoff=${btoa(JSON.stringify({ v: 2, chords: [], heard: [], module: null, mic: false }))}; Max-Age=604800; Path=/; SameSite=Lax; Secure`;
    const m = await import('./installState');
    expect(m.takeHandoff()).toBeNull();
  });
});

describe('install record shared by tabs', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    vi.restoreAllMocks();
  });

  function storage(first: object) {
    let value: string | null = JSON.stringify(first);
    const box = { full: false, put: (o: object) => (value = JSON.stringify(o)), get: () => JSON.parse(value ?? 'null') as unknown };
    vi.stubGlobal('localStorage', {
      getItem: () => value,
      setItem: (_: string, v: string) => {
        if (box.full) throw new DOMException('full', 'QuotaExceededError');
        value = v;
      },
    });
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    return box;
  }

  it('keeps what another tab saved since this one last read', async () => {
    const box = storage({ v: 1, sessions: 1, routines: true });
    const m = await import('./installState');
    expect(m.readInstallState().sessions).toBe(1);
    box.put({ v: 1, sessions: 2, reminded: true, routines: true });
    m.writeInstallState({ routines: false });
    expect(box.get()).toEqual({ v: 1, sessions: 2, reminded: true, routines: false });
    box.put({ v: 1, sessions: 5 });
    m.countFinishedSession();
    expect(box.get()).toEqual({ v: 1, sessions: 6 });
  });

  it('holds only the answer storage refused, until a write works', async () => {
    const box = storage({ v: 1 });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const m = await import('./installState');
    box.full = true;
    m.writeInstallState({ skipped: 1 });
    box.full = false;
    box.put({ v: 1, sessions: 2 });
    m.writeInstallState({ welcomed: true });
    expect(box.get()).toEqual({ v: 1, sessions: 2, skipped: 1, welcomed: true });
    box.put({ v: 1, skipped: 9 });
    m.writeInstallState({ reminded: true });
    expect(box.get()).toEqual({ v: 1, skipped: 9, reminded: true });
  });

  it('keeps this tab\'s answers when storage stops being readable', async () => {
    storage({ v: 1, sessions: 1 });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const m = await import('./installState');
    m.writeInstallState({ skipped: 1 });
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    m.writeInstallState({ welcomed: true });
    expect(m.readInstallState()).toEqual({ v: 1, sessions: 1, skipped: 1, welcomed: true });
  });
});
