// @vitest-environment happy-dom
/// <reference lib="dom" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const script = readFileSync(join(ROOT, 'public/app/launch.js'), 'utf8');
const page = document.documentElement;
const shows = (id: string) => getComputedStyle(document.querySelector(id === 'stuck' ? '.boot-stuck' : `#${id}`) as HTMLElement).display !== 'none';

describe('what paints before the app', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    page.className = '';
    page.removeAttribute('data-app');
    document.head.innerHTML = `<style>${/<style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? ''}</style>`;
    document.body.innerHTML = /<div id="boot"[\s\S]*<\/main>/.exec(html)?.[0] ?? '';
  });
  const reload = vi.spyOn(location, 'reload').mockImplementation(() => undefined);
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  /** What the last load listens for. A real reload takes it along; here every load shares one window. */
  let heard: Parameters<typeof window.addEventListener>[] = [];
  const run = () => {
    for (const [type, listener, options] of heard) window.removeEventListener(type, listener, options);
    const add = vi.spyOn(window, 'addEventListener');
    new Function(script)();
    heard = add.mock.calls.slice() as typeof heard;
    add.mockRestore();
  };
  /** The app's module script failing to load. */
  const missing = () => {
    const app = document.createElement('script');
    app.type = 'module';
    // Defined, not set: happy-dom would try to load it.
    Object.defineProperty(app, 'src', { value: `${location.origin}/assets/index-gone.js` });
    document.body.append(app);
    app.dispatchEvent(new Event('error'));
  };
  /** Something on the page throwing. happy-dom's own target is not `window`, so it is set. */
  const thrown = () => {
    const error = new ErrorEvent('error', { filename: `${location.origin}/x.js` });
    Object.defineProperty(error, 'target', { value: window });
    window.dispatchEvent(error);
  };

  it('is the launch screen, even when launch.js never runs', () => {
    expect(shows('boot')).toBe(true);
    expect(shows('intro')).toBe(false);
  });

  /** One load of the page whose script fails: the seconds until it loads again, or null when it stops trying. */
  const failedLoad = (fail: () => void) => {
    page.className = '';
    reload.mockClear();
    run();
    fail();
    window.dispatchEvent(new Event('load'));
    for (let sec = 1; sec <= 30; sec++) {
      vi.advanceTimersByTime(1000);
      if (reload.mock.calls.length) return sec;
    }
    return null;
  };

  it.each([['missing', missing], ['thrown', thrown]])('loads again on a %s script, for about three minutes, then says so with a key', (_, fail) => {
    const waits = Array.from({ length: 18 }, () => failedLoad(fail));
    expect(waits[0]).toBe(4);
    expect(waits.reduce<number>((a, w) => a + (w ?? NaN), 0)).toBe(174);
    expect(failedLoad(fail)).toBeNull();
    expect([shows('boot'), shows('stuck'), shows('intro')]).toEqual([true, true, false]);
    // A link to this same page: it works without launch.js, and with an older copy of it.
    expect(document.querySelector('.boot-stuck a')?.getAttribute('href')).toBe('');
    expect(document.getElementById('boot')?.getAttribute('role')).toBe('status');
    expect(failedLoad(fail)).toBe(4);
  });

  it('leaves an app that starts alone, and gives the next release all its tries', () => {
    failedLoad(missing);
    expect(failedLoad(missing)).toBe(10);
    reload.mockClear();
    run();
    thrown();
    window.dispatchEvent(new Event('load'));
    page.setAttribute('data-app', '');
    vi.advanceTimersByTime(60_000);
    expect(reload).not.toHaveBeenCalled();
    expect(page.className).toBe('');
    window.dispatchEvent(new Event('pagehide'));
    page.removeAttribute('data-app');
    expect(failedLoad(missing)).toBe(4);
  });

  it('keeps counting when the app starts while the page is already loading again', () => {
    expect(failedLoad(missing)).toBe(4);
    page.setAttribute('data-app', '');
    window.dispatchEvent(new Event('pagehide'));
    page.removeAttribute('data-app');
    expect(failedLoad(missing)).toBe(10);
  });

  it('keeps out of a script that is not its own', () => {
    run();
    const other = document.createElement('script');
    other.type = 'module';
    Object.defineProperty(other, 'src', { value: 'https://elsewhere.test/x.js' });
    document.body.append(other);
    other.dispatchEvent(new Event('error'));
    vi.advanceTimersByTime(60_000);
    expect(reload).not.toHaveBeenCalled();
  });

  it.each(['getItem', 'setItem'])('says so at once where the tries can’t be counted (%s throws)', (broken) => {
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined, [broken]: () => { throw new Error('no storage'); } });
    expect(failedLoad(missing)).toBeNull();
    expect(page.className).toBe('no-app');
  });

  it('is the intro without scripts', () => {
    const noscript = /<noscript><style>([\s\S]*?)<\/style><\/noscript>/.exec(html)?.[1] ?? '';
    document.head.insertAdjacentHTML('beforeend', `<style>${noscript}</style>`);
    expect(shows('intro')).toBe(true);
    expect(shows('boot')).toBe(false);
  });
});
