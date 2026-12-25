import { chromium } from 'playwright-core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { artContrast } from './verify-art.mjs';

// artContrast must skip text an overflow box clips out of view, but only when that box clips the text: a positioned
// box escapes every clip below its containing block. The grey text passes on the black canvas and fails on
// the ink, so whatever counts as visible is reported.
const page = `<style>
  body { margin: 0; --canvas: #000; --ambient-pool: #000; --ambient-lamp: transparent; --ambient-ink: #555;
    --ambient-quiet: 0px; --ambient-hush: 1; color: #777; font: 16px sans-serif; }
  .room { position: relative; height: 400px; }
  .ambient, .ambient-doodles { position: absolute; inset: 0; }
  .clip { overflow: hidden; height: 20px; width: 200px; }
</style>
<div class="room">
  <div class="ambient"><div class="ambient-doodles"></div></div>
  <div class="clip" style="margin-top: 20px"><span style="position: absolute; top: 120px">escapes-static-clip</span></div>
  <div class="clip"><span style="display: block; margin-top: 60px">static-clipped</span></div>
  <div class="clip" style="transform: translateZ(0)"><span style="position: absolute; top: 60px">absolute-under-transform</span></div>
  <div class="clip" style="transform: translateZ(0)"><span style="position: fixed; top: 60px">fixed-under-transform</span></div>
  <div class="clip" style="translate: 0 0"><span style="position: fixed; top: 60px">fixed-under-translate</span></div>
</div>`;

let browser;
beforeAll(async () => {
  browser = await chromium.launch();
}, 30_000);
afterAll(() => browser?.close());

it('counts clipped text only where the clip box contains it', async () => {
  const tab = await browser.newPage();
  await tab.setContent(page);
  const reported = (await tab.evaluate(artContrast)).map((line) => line.split('"')[1]);
  expect(reported).toEqual(['escapes-static-clip']);
}, 30_000);

// The art runs to the top edge but is hushed above --ambient-quiet: a title there is measured against the hushed
// ink, and the same text below the band, across its edge, or pinned (sticky or fixed, so the page can scroll full
// ink under it) against the full ink.
it('measures the title band against the hushed art', async () => {
  const tab = await browser.newPage();
  await tab.setContent(page.replace('--ambient-quiet: 0px; --ambient-hush: 1;', '--ambient-quiet: 100px; --ambient-hush: .1;').replace(
    /<div class="clip"[\s\S]*<\/div>\n<\/div>/,
    `<b style="position: absolute; top: 20px; color: #888">in-band</b><b style="position: absolute; top: 200px; color: #888">below-band</b>
    <b style="position: absolute; top: 90px; color: #888">straddles-edge</b>
    <header style="position: sticky; top: 0; height: 40px"><b style="color: #888">sticky-header</b></header>
    <b style="position: fixed; top: 50px; left: 200px; color: #888">fixed-title</b>\n</div>`,
  ));
  const reported = (await tab.evaluate(artContrast)).map((line) => line.split('"')[1]);
  expect(reported.sort()).toEqual(['below-band', 'fixed-title', 'sticky-header', 'straddles-edge']);
}, 30_000);
