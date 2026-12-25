// @vitest-environment happy-dom
import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { library } from '../store/library';
import type { Task } from '../store/model';
import { AnyDrill } from './AnyDrill';

it('saves other chords as a new task, so its best starts again', async () => {
  const old: Task = { id: 'gc', title: 'G ↔ C', drill: 'changes', seconds: 60, note: '', chords: ['G', 'C'] };
  const at = { id: 'r', name: 'R', chords: ['G', 'C', 'D'], tasks: [old], createdAt: 0, updatedAt: 0 };
  vi.spyOn(library, 'load').mockResolvedValue(undefined);
  vi.spyOn(library, 'get').mockReturnValue({ ...library.get(), status: 'ready', routines: [at], active: 'r' });
  const replace = vi.spyOn(library, 'replaceTask').mockResolvedValue(undefined);
  history.replaceState(null, '', '/app/drills?edit=r/gc');
  const { el, unmount } = mount(<AnyDrill />);
  await act(async () => undefined);
  const click = (label: string, within: ParentNode = el) => act(async () => [...within.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)?.click());
  await click('D', el.querySelector('[aria-label^="Chord for From"], [aria-label^="Chord for To"]') ?? el);
  await click('Save');
  const [routineId, taskId, saved] = replace.mock.calls[0] ?? [];
  expect([routineId, taskId]).toEqual(['r', 'gc']);
  expect(saved?.[0]?.chords).toContain('D');
  expect(saved?.[0]?.id).not.toBe('gc');
  unmount();
});
