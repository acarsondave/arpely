// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { SongLibrary } from './Library';

let view: ReturnType<typeof mount>;

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  view = mount(<SongLibrary />);
  await vi.waitFor(() => expect(view.el.textContent).toContain('Riffs to learn'));
});
afterEach(() => {
  view.unmount();
  vi.unstubAllGlobals();
});

const search = (q: string) => {
  const input = view.el.querySelector('input') as HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, q);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

it('shows a riff that matches without saying nothing was found', () => {
  search('peter gunn');
  expect(view.el.textContent).toContain('Peter Gunn');
  expect(view.el.textContent).not.toContain('No songs');
});

it('says so when neither a song nor a riff matches', () => {
  search('zzz');
  expect(view.el.textContent).toContain('No songs, artists or riffs with “zzz”');
});
