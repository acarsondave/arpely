import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { LandingArt } from './installArt';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['a Mac', MAC, 0, /aria-label="[^"]*Dock"/],
  ['Windows', WIN, 10, /aria-label="[^"]*taskbar"/],
  ['an iPad', MAC, 5, /aria-label="[^"]*Home Screen"/],
])('draws where Arpely lands on %s, before and after installing', (_, userAgent, maxTouchPoints, place) => {
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints });
  for (const done of [false, true]) expect(renderToStaticMarkup(<LandingArt done={done} />)).toMatch(place);
});
