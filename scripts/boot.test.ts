import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The launch screen in index.html can't read tokens.css: it paints before any stylesheet. It copies them
// instead, so a token change must reach it too, or the hand-over to the app shows a seam.
const ROOT = join(import.meta.dirname, '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const style = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
const tokens = readFileSync(join(ROOT, 'src/app/tokens.css'), 'utf8');
function token(name: string) {
  const value = tokens.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
  if (!value) throw new Error(`tokens.css has no --${name}`);
  return value;
}
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');
function pair(name: string) {
  const m = token(name).match(/light-dark\((#\w{6}),\s*(#\w{6})\)/);
  if (!m) throw new Error(`--${name} is not a light-dark() pair of hex colours`);
  return [m[1], m[2]];
}

describe('launch screen', () => {
  it('paints on the canvas colour, in both themes', () => {
    const backgrounds = [...style.matchAll(/background: (light-dark\(#[^)]*\))/g)].map((m) => m[1]);
    expect(backgrounds).toHaveLength(2); // the page and the launch screen
    for (const b of backgrounds) expect(b).toBe(token('canvas'));
  });

  it('draws the mark in the brand colours', () => {
    expect(html).toContain(`fill="${token('brand')}"`);
    expect(html).toContain(`stroke="${token('on-brand')}"`);
  });

  it('rings in the tint and strings in label3', () => {
    const [tintL, tintD] = pair('tint');
    const [l3L, l3D] = pair('label3');
    expect(style).toContain(`light-dark(rgb(${rgb(tintL)} /`);
    expect(style).toContain(`rgb(${rgb(tintD)} /`);
    expect(style).toContain(`light-dark(rgb(${rgb(l3L)} /`);
    expect(style).toContain(`rgb(${rgb(l3D)} /`);
  });

  it('has its Try again key in the primary button’s colours', () => {
    expect(style).toContain(`color: ${token('on-tint')}; background-color: ${token('tint')}`);
  });

  it('waits out the hold-wait, enters and leaves on the motion tokens', () => {
    const ease = token('ease-out');
    expect(style).toContain(`${token('dur-enter')} ${ease} ${token('dur-hold-wait')} both`);
    expect(style).toContain(`transition: opacity ${token('dur-base')} ${ease}`);
    // The first pluck rings as the mark lands, then once per --dur-rec.
    const landed = parseInt(token('dur-hold-wait')) + parseInt(token('dur-enter'));
    expect(style).toContain(`boot-ring ${token('dur-rec')} ${ease} ${landed}ms infinite`);
  });
});
