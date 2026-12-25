// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { library } from '../store/library';
import type { Task } from '../store/model';
import { Today } from './Today';

vi.mock('../ui/media', async (real) => ({ ...(await real<typeof import('../ui/media')>()), useDesktop: () => true }));

const task = (id: string): Task => ({ id, title: id, drill: 'none', seconds: 60, note: '' });
const titles = (id: string) => library.get().routines.find((r) => r.id === id)?.tasks.map((t) => t.title);
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 20)));
const button = (name: string, within = '') => [...document.querySelectorAll<HTMLButtonElement>(`${within} button`)].find((b) => b.textContent.trim() === name);
const save = (label = 'Save') => act(() => button(label, '[data-inspector]')?.click());

const nameField = () => document.querySelector<HTMLInputElement>('[data-inspector] input[aria-label="Name"]');
const press = (key: string) => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));

function type(input: HTMLInputElement | null, to: string) {
  if (!input) throw new Error('No field to type in');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, to);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Names a task in the list's own row, then opens it in the full editor. The A key rests while an editor is open. */
function addThroughMore(title: string) {
  act(() => button('Add task', 'li')?.click());
  type(document.querySelector('li input'), title);
  act(() => button('More')?.click());
}

let from = '', other = '', close = () => {};

async function openToday() {
  vi.stubGlobal('indexedDB', new IDBFactory());
  await library.load();
  await library.dismissUndo();
  other = await library.createRoutine({ name: 'Evening', chords: ['A', 'D'], tasks: [task('scales')] }, true);
  from = await library.createRoutine({ name: 'Morning', chords: ['A', 'D'], tasks: [task('warm-up')] });
  ({ unmount: close } = mount(<Today />));
  await settle();
}

async function editTask() {
  await openToday();
  press('e');
  type(nameField(), 'Slow warm-up');
}

afterEach(() => close());

it('saves an edit to the routine it was opened from after a switch, and names that routine', async () => {
  await editTask();
  expect(document.querySelector('[data-inspector]')?.textContent).not.toContain('Morning');
  await act(() => library.setActive(other));
  expect(document.querySelector('[data-inspector]')?.textContent).toContain('Morning');
  save();
  await vi.waitFor(() => expect(titles(from)).toEqual(['Slow warm-up']));
  expect(titles(other)).toEqual(['scales']);
  await vi.waitFor(() => expect(button('Save')).toBeUndefined());
});

it.each([
  ['task', () => library.deleteTask(from, 'warm-up'), 'This task couldn’t be saved: it was deleted'],
  ['routine', () => library.deleteRoutine(from), 'This task couldn’t be saved: its routine was deleted'],
])('keeps the editor open and says so when its %s is gone', async (_, remove, says) => {
  await editTask();
  await act(() => library.setActive(other));
  await act(remove);
  save();
  await vi.waitFor(() => expect(document.querySelector('[data-inspector] [role="alert"]')?.textContent).toBe(says));
  expect(nameField()?.value).toBe('Slow warm-up');
});

it('adds a new task to the routine it was started in, and starts the next one on its own form', async () => {
  await openToday();
  addThroughMore('Bends');
  await act(() => library.setActive(other));
  save('Add task');
  await vi.waitFor(() => expect(titles(from)).toEqual(['warm-up', 'Bends']));
  await vi.waitFor(() => expect(nameField()).toBeNull());
  addThroughMore('Slides');
  await act(() => library.setActive(from));
  addThroughMore('Trills');
  expect(nameField()?.value).toBe('Trills');
});

it('opens a new task for an empty routine over an editor left on another one', async () => {
  await editTask();
  await act(() => library.createRoutine({ name: 'Empty', chords: [], tasks: [] }));
  act(() => button('Add your first task')?.click());
  expect(nameField()?.value).toBe('');
  expect(document.activeElement).toBe(nameField());
  expect(document.querySelector('[data-inspector]')?.textContent).not.toContain('Morning');
});

it('keeps a first task with the empty routine it was typed in, and an untouched form with none', async () => {
  await openToday();
  const empty = await act(() => library.createRoutine({ name: 'Empty', chords: [], tasks: [] }));
  const bare = await act(() => library.createRoutine({ name: 'Bare', chords: [], tasks: [] }));
  await act(() => library.setActive(empty));
  type(nameField(), 'Bends');
  await act(() => library.setActive(bare));
  expect(nameField()?.value).toBe('Bends');
  expect(document.querySelector('[data-inspector]')?.textContent).toContain('Empty');
  await act(() => library.setActive(other));
  save('Add task');
  await vi.waitFor(() => expect(titles(empty)).toEqual(['Bends']));
  expect(titles(bare)).toEqual([]);
  await act(() => library.setActive(bare));
  type(nameField(), 'Slides');
  type(nameField(), '');
  await act(() => library.setActive(other));
  expect(nameField()).toBeNull();
  await act(() => library.setActive(bare));
  nameField()?.blur();
  press('a');
  expect(document.activeElement).toBe(nameField());
});

it('keeps an open editor and its text while Quick is up', async () => {
  await editTask();
  act(() => button('Quick')?.click());
  expect(document.querySelector('[data-inspector]')?.getAttribute('aria-label')).toBe('Quick');
  press('Escape');
  expect(document.querySelector('[data-inspector]')?.getAttribute('aria-label')).toBe('Task editor');
  expect(nameField()?.value).toBe('Slow warm-up');
});
