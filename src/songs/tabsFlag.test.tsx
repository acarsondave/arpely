// @vitest-environment happy-dom
import { isValidElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Flag } from '../app/flags';

const on = new Set<Flag>();
vi.mock('../app/flags', () => ({ flagOn: (f: Flag) => on.has(f) }));
const { songsPage } = await import('./route');

/** The screen an address opens, by its component's name. */
const opens = (search: string) => {
  const { body } = songsPage(search);
  return isValidElement(body) && typeof body.type === 'function' ? body.type.name : null;
};

describe('the tabs flag', () => {
  beforeEach(() => on.clear());

  it('opens a song\u2019s tab only with the flag on', () => {
    expect(opens('?riff=new&song=stand-by-me')).toBe('BuiltIn');
    on.add('tabs');
    expect(opens('?riff=new&song=stand-by-me')).toBe('SongTabEditor');
  });
});
