// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { library } from '../store/library';
import { Today } from './Today';

// No stylesheet here, so a closing overlay has no way out to animate.
vi.mock('../ui/exit', () => ({ ExitGhost: () => null }));
vi.mock('../ui/media', async (real) => ({ ...(await real<typeof import('../ui/media')>()), useDesktop: () => true }));

// sr-only text is absolutely placed. In a scroll pane that isn't positioned it lands in <main> at its full
// list offset, and <main> grew by that much: a long routine scrolled Today to a blank page.
it('holds every hidden label inside the pane that scrolls it', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  await library.load();
  await library.createRoutine({ name: 'R', chords: ['A', 'D', 'E'], tasks: [{ id: 'a', title: 'a', drill: 'none', seconds: 60, note: '' }] }, true);
  const { el, unmount } = mount(<Today />);
  await act(async () => undefined);
  const panes = [...el.querySelectorAll('.overflow-y-auto')];
  expect(panes.length).toBeGreaterThan(1);
  expect(el.querySelector('.overflow-y-auto .sr-only')).not.toBeNull();
  expect(panes.filter((p) => !p.classList.contains('relative')).map((p) => p.className)).toEqual([]);
  unmount();
});

it('opens the next module from its card, and adds it as a routine beside the current one', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  await library.load();
  await library.createRoutine({ name: 'Mine', chords: ['A', 'D', 'E'], tasks: [{ id: 'a', title: 'a', drill: 'none', seconds: 60, note: '' }] }, true);
  const { el, unmount } = mount(<Today />);
  await act(async () => undefined);
  expect(el.querySelector('[aria-disabled="true"]')).toBeNull();
  const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === name);
  const before = library.get().routines.length;
  await act(async () => button('Preview')?.click());
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Module 3');
  await act(async () => button('Create and switch')?.click());
  await vi.waitFor(() => expect(library.get().routines.length).toBe(before + 1));
  const { routines, active } = library.get();
  expect(routines.find((r) => r.name === 'Mine')?.tasks).toHaveLength(1);
  expect(routines.find((r) => r.id === active)?.name).toBe('Module 3');
  unmount();
});

it('opens the note finder from Notes, one step back from Today', async () => {
  const { unmount } = mount(<Today />);
  await act(async () => undefined);
  await act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Notes'))?.click());
  expect(location.search).toBe('?d=finder');
  expect(history.state).toMatchObject({ fromPicker: true });
  unmount();
});
