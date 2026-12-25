// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { mount } from '../app/testDom';
import { artFor } from './headstockArt';
import { MakersMark } from './MakersMark';

// Each gradient stop and the edge read a --mark-* variable from headstock.css. A stop added or a variable
// renamed without the other paints that stop black with no error, so every name the mark asks for must be defined.
it('defines every colour variable both finishes ask for', () => {
  // Read from disk (Vitest runs from the repo root): it hands CSS imports, ?raw included, to an empty stub.
  // Only the .hs-mark rule counts, so a name in a comment or another selector can't satisfy the check.
  const rule = /\.hs-mark \{([^}]*)\}/.exec(readFileSync('src/ui/headstock.css', 'utf8'))?.[1] ?? '';
  const defined = new Set([...rule.matchAll(/(--mark-[\w-]+)\s*:/g)].map((m) => m[1]));
  const arts = [artFor('3+3', false), artFor('inline', true)];
  expect(arts.map((a) => a.mark.finish).sort()).toEqual(['foil', 'pearl']);
  for (const art of arts) {
    const { el, unmount } = mount(<MakersMark art={art} />);
    const used = [...el.querySelectorAll('[style]')].flatMap((n) => [...(n.getAttribute('style') ?? '').matchAll(/var\((--mark-[\w-]+)\)/g)].map((m) => m[1]));
    unmount();
    // Stops plus the edge, so an empty list can't pass by matching nothing.
    expect(used.length).toBeGreaterThan(4);
    expect(used.filter((v) => !defined.has(v))).toEqual([]);
  }
});
