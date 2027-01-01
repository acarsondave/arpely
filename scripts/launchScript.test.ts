// @vitest-environment happy-dom
/// <reference lib="dom" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const script = readFileSync(join(ROOT, 'public/app/launch.js'), 'utf8');
const page = document.documentElement;
const shows = (id: string) => getComputedStyle(document.getElementById(id) as HTMLElement).display !== 'none';

describe('what paints before the app', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    page.className = '';
    page.removeAttribute('data-app');
    document.head.innerHTML = `<style>${/<style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? ''}</style>`;
    document.body.innerHTML = '<div id="boot"><div id="stuck" class="boot-stuck"><button id="boot-again"></button></div></div><main id="intro">Words for a crawler</main>';
  });
  const reload = vi.spyOn(location, 'reload').mockImplementation(() => undefined);
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  const run = () => {
    new Function(script)();
  };
  /** The app's module script failing to load. */
  const missing = () => {
    const app = document.createElement('script');
    app.type = 'module';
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

  /** One load of the page whose script fails: what it did in the 12 seconds after. */
  const failedLoad = (fail: () => void) => {
    page.className = '';
    reload.mockClear();
    run();
    fail();
    window.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(3000);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(9000);
    return reload.mock.calls.length ? 'again' : page.className;
  };

  it.each([['missing', missing], ['thrown', thrown]])('loads again on a %s script, for about three minutes, then says so with a key', (_, fail) => {
    for (let i = 0; i < 18; i++) expect(failedLoad(fail)).toBe('again');
    expect(failedLoad(fail)).toBe('no-app');
    expect(shows('boot')).toBe(true);
    expect(shows('intro')).toBe(false);
    expect(shows('stuck')).toBe(true);
    document.getElementById('boot-again')?.click();
    expect(reload).toHaveBeenCalledOnce();
    expect(failedLoad(fail)).toBe('again');
  });

  it('leaves an app that starts alone, and gives the next release all its tries', () => {
    failedLoad(missing);
    expect(sessionStorage).toHaveLength(1);
    reload.mockClear();
    run();
    thrown();
    window.dispatchEvent(new Event('load'));
    page.setAttribute('data-app', '');
    vi.advanceTimersByTime(60_000);
    expect(reload).not.toHaveBeenCalled();
    expect(page.className).toBe('');
    expect(sessionStorage).toHaveLength(0);
  });

  it('never loads again where the tries can’t be counted', () => {
    vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(failedLoad(missing)).toBe('no-app');
    expect(reload).not.toHaveBeenCalled();
  });

  it('is the intro without scripts', () => {
    const noscript = /<noscript><style>([\s\S]*?)<\/style><\/noscript>/.exec(html)?.[1] ?? '';
    document.head.insertAdjacentHTML('beforeend', `<style>${noscript}</style>`);
    expect(shows('intro')).toBe(true);
    expect(shows('boot')).toBe(false);
  });
});
