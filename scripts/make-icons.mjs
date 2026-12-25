// Renders the PWA icons, the favicon and the share card from the Logo.tsx geometry, in headless Chromium.
// Run: node scripts/make-icons.mjs. Keep the glyph below in step with src/ui/Logo.tsx.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('..', import.meta.url));
const icons = `${root}public/app/icons/`;
const TINT = '#c93400';
const ON = '#fff';

// cut: 'full' (40 px and up), 'small' (29-32 px: heavier strokes), 'tiny' (16 px favicon: no string).
function glyph(cut) {
  const w = cut === 'tiny' ? 15 : cut === 'small' ? 11.5 : 8.6;
  const r = cut === 'tiny' ? 21 : 17.5;
  const cy = cut === 'tiny' ? 50 : 44.5;
  const y = cy + r + w * (cut === 'small' ? 1.25 : 1.5);
  const string = cut === 'tiny' ? '' : `<path d="M-10 ${y}H110" stroke-width="${cut === 'small' ? 6.5 : 5}" opacity=".72"/>`;
  return `<g fill="none" stroke="${ON}" stroke-linecap="round">${string}<g stroke-width="${w}"><circle cx="50" cy="${cy}" r="${r}"/><path d="M${50 + r} ${cy - r}V${cy + r}"/></g></g>`;
}

// Full-bleed for maskable and iOS (the OS rounds it; the glyph sits inside the 80% safe zone), rounded otherwise.
// iOS rounds the touch icon itself and shows no mask, so it bleeds without shrinking the glyph (scale 1).
const icon = (cut, bleed, scale = 0.8) => {
  const tile = bleed ? `<rect width="100" height="100" fill="${TINT}"/>` : `<rect width="100" height="100" rx="28" fill="${TINT}"/>`;
  const g = bleed && scale !== 1 ? `<g transform="translate(${50 - 50 * scale} ${50 - 50 * scale}) scale(${scale})">${glyph(cut)}</g>` : glyph(cut);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><clipPath id="c">${bleed ? '<rect width="100" height="100"/>' : '<rect width="100" height="100" rx="28"/>'}</clipPath>${tile}<g clip-path="url(#c)">${g}</g></svg>`;
};

const wordPath = readFileSync(`${root}src/ui/Wordmark.tsx`, 'utf8').match(/ d="([^"]+)"/)[1];
// The share card keeps its layout (headline, chord card); only its brand lockup is repainted, so this is idempotent.
const ogLockup = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="96" viewBox="0 0 420 96">
<rect width="420" height="96" fill="#000"/>
<g transform="translate(10 16)"><svg width="64" height="64" viewBox="0 0 100 100">${icon('full', false).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg></g>
<g transform="translate(90 30) scale(.0498)" fill="#fff"><path d="${wordPath}"/></g></svg>`;

const jobs = [
  ['favicon.svg', icon('tiny', false), 0],
  ['favicon-32.png', icon('small', false), 32],
  ['icon-192.png', icon('full', false), 192],
  ['icon-512.png', icon('full', false), 512],
  ['icon-maskable-512.png', icon('full', true), 512],
  // iOS draws its own rounded corners and shows transparency as black, so the touch icon is full-bleed.
  ['apple-touch-icon.png', icon('full', true, 1), 180],
];

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [name, svg, px] of jobs) {
    if (!px) { writeFileSync(icons + name, svg); continue; }
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(`<style>*{margin:0}svg{display:block;width:${px}px;height:${px}px}</style>${svg}`);
    await page.screenshot({ path: icons + name, omitBackground: true });
  }
  const card = readFileSync(`${root}public/og.png`).toString('base64');
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(`<style>*{margin:0}body{position:relative}svg{position:absolute;left:70px;top:143px}</style><img src="data:image/png;base64,${card}">${ogLockup}`);
  await page.screenshot({ path: `${root}public/og.png` });
} finally {
  await browser.close();
}
console.log('icons written');
