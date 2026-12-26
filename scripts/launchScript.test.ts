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
    document.body.innerHTML = '<div id="boot"></div><main id="intro">Words for a crawler</main>';
  });
  afterEach(() => vi.useRealTimers());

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

  it.each([['missing', missing], ['thrown', thrown]])('stays the launch screen on a %s script, then gives up', (_, fail) => {
    run();
    fail();
    window.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(3000);
    expect(page.className).toBe(''); // still the default above; happy-dom keeps a style once it is read
    vi.advanceTimersByTime(3000);
    expect(shows('intro')).toBe(true);
    expect(shows('boot')).toBe(false);
  });

  it('is the intro without scripts', () => {
    const noscript = /<noscript><style>([\s\S]*?)<\/style><\/noscript>/.exec(html)?.[1] ?? '';
    document.head.insertAdjacentHTML('beforeend', `<style>${noscript}</style>`);
    expect(shows('intro')).toBe(true);
    expect(shows('boot')).toBe(false);
  });
});
