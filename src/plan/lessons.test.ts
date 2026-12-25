import { expect, it } from 'vitest';
import { MODULES } from './curriculum';
import { lessonUrl } from './lessons';

it('gives every module its own lesson page', () => {
  const pages = MODULES.map((m) => lessonUrl(m.n));
  expect(pages.join()).not.toContain('undefined');
  expect(new Set(pages).size).toBe(MODULES.length);
});
