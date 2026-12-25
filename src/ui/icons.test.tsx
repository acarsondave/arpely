import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { IconComponent } from './Icon';
import * as icons from './icons';

// Shapes are measured on first draw, so a glyph the measuring can't read would only fail on its own screen.
it('draws every icon in every weight', () => {
  const all = Object.entries(icons).filter((e): e is [string, IconComponent] => typeof e[1] === 'function');
  expect(all.length).toBeGreaterThan(100);
  for (const [name, Icon] of all)
    for (const weight of ['regular', 'fill', 'duotone'] as const) expect(renderToStaticMarkup(<Icon weight={weight} />), name).toContain('<svg');
});
