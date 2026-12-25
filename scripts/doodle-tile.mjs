#!/usr/bin/env node
// Builds src/app/art/doodles.svg, the one repeating tile behind the overview screens, from Khushmeen
// Sidhu's Doodle Icons (CC0, https://khushmeen.com/icons.html), via the MIT svatsa159/react-doodle-icons copy,
// and a few guitar drawings of our own. The icons ship as outlined strokes, so only each <path d> is kept, rounded
// to whole units of its ~150-unit box (under a fifth of a tile px at the 18-27px they are drawn). The tile is a
// mask: shape only, coloured by CSS.
//
// The look is a chat wallpaper: many small doodles, scattered rather than gridded, packed
// close, and about a whole day rather than one subject. So placement is a seeded dart throw on a torus (the tile's
// edges wrap), not a cell grid, and the tile is larger than a laptop's content area, so it is rarely seen twice over.
//
// Usage: node scripts/doodle-tile.mjs <path to Doodle Icons src/icons> (e.g. a clone of
// github.com/svatsa159/react-doodle-icons at b51da03, which carries the original SVGs).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LIFE, MUSIC, OURS, steps, STROKE } from './doodle-icons.mjs';

const dir = process.argv[2];
if (!dir) throw new Error('Pass the Doodle Icons src/icons folder');

// Larger than a laptop's content area, so nothing on it is seen twice there.
const W = 1200;
const H = 900;
// The longest side of each doodle, in tile px: small, like the reference, in four sizes so it never reads as a grid.
// 18px is the floor: below it the strokes thin under 1px and fade out on the light page.
const SIZES = [18, 21, 24, 27];
// Clear space between two doodles' bounding circles: a dense field whose strokes never touch.
const GAP = 10;

// A fixed seed, so a rebuild gives the same tile byte for byte.
let seed = 288;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const defs = [];
const boxes = [...MUSIC, ...LIFE].map((name, i) => {
  const svg = readFileSync(join(dir, `${name}.svg`), 'utf8');
  const [, w, h] = svg.match(/<svg width="([\d.]+)" height="([\d.]+)"/) ?? [];
  if (!w || !h) throw new Error(`${name}: no size`);
  const ds = [...svg.matchAll(/<path[^>]* d="([^"]+)"/g)].map((m) => steps(m[1]));
  if (!ds.length) throw new Error(`${name}: no paths`);
  defs.push(`<path id="d${i}" d="${ds.join('')}"/>`);
  return { w: +w, h: +h, music: i < MUSIC.length };
});
for (const d of Object.values(OURS)) {
  defs.push(`<path id="d${boxes.length}" class="o" d="${steps(d)}"/>`);
  boxes.push({ w: 150, h: 150, music: true });
}

// Distance on the torus, so a doodle near one edge keeps its gap from one near the opposite edge.
const wrap = (d, span) => Math.min(Math.abs(d), span - Math.abs(d));
const apart = (p, q) => Math.hypot(wrap(p.x - q.x, W), wrap(p.y - q.y, H));
// Past this, a twin is out of sight and one drawing is as good as another.
const FAR = 700;
const placed = [];
// Throw until 20000 darts in a row have missed: the field is then full to the gap, with no visible holes.
for (let miss = 0; miss < 20000; ) {
  const size = SIZES[Math.floor(rand() * SIZES.length)];
  const p = { x: rand() * W, y: rand() * H, r: size * 0.6, size, i: 0 };
  if (placed.some((q) => apart(p, q) < p.r + q.r + GAP)) {
    miss++;
    continue;
  }
  miss = 0;
  // Deal the drawing whose nearest twin is furthest away, with chance among the best few, so two alike never share a
  // glance. A music twin counts as further off than it is, so music comes round more often: still a guitar room.
  const best = boxes
    .map((box, k) => ({ k, far: Math.min(FAR, ...placed.filter((q) => q.i === k).map((q) => apart(p, q))) * (box.music ? 1.4 : 1) }))
    .sort((q, r) => r.far - q.far || q.k - r.k)
    .slice(0, 12);
  p.i = best[Math.floor(rand() * best.length)].k;
  placed.push(p);
}

const uses = [];
for (const { x, y, size, i } of placed) {
  const { w, h } = boxes[i];
  const rot = Math.round((rand() - 0.5) * 60);
  const s = size / Math.max(w, h);
  // Copies across each edge it crosses, so the tile repeats without a seam.
  const reach = size * 0.75;
  const xs = [0, ...(x + reach > W ? [-W] : []), ...(x - reach < 0 ? [W] : [])];
  const ys = [0, ...(y + reach > H ? [-H] : []), ...(y - reach < 0 ? [H] : [])];
  for (const dx of xs) {
    for (const dy of ys) {
      const t = `translate(${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}) rotate(${rot}) scale(${s.toFixed(3)}) translate(${-w / 2} ${-h / 2})`;
      uses.push(`<use href="#d${i}" transform="${t}"/>`);
    }
  }
}

const style = `<style>.o{fill:none;stroke:#000;stroke-width:${STROKE};stroke-linecap:round;stroke-linejoin:round}</style>`;
const out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${style}<defs>${defs.join('')}</defs>${uses.join('')}</svg>\n`;
writeFileSync(new URL('../src/app/art/doodles.svg', import.meta.url), out);
const twins = placed.map((p) => Math.min(...placed.filter((q) => q !== p && q.i === p.i).map((q) => apart(p, q))));
const music = placed.filter((p) => boxes[p.i].music).length;
console.log(`doodles.svg: ${out.length} bytes, ${boxes.length} drawings, ${placed.length} doodles (${music} music), ${uses.length} placements, nearest twins ${Math.round(Math.min(...twins))}px apart`);
