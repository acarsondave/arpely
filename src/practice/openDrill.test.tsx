// @vitest-environment happy-dom
import { act, type ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { getSessionPlan } from '../plan/session';
import { library } from '../store/library';
import { DRILLS } from '../store/model';
import { AnyDrill } from './AnyDrill';
import { Room } from './Room';

beforeEach(() => {
  vi.spyOn(library, 'load').mockResolvedValue(undefined);
  vi.spyOn(library, 'get').mockReturnValue({ ...library.get(), status: 'ready' });
});
afterEach(() => vi.restoreAllMocks());

async function press(screen: ReactElement, label: string) {
  history.replaceState(null, '', '/app/drills');
  const m = mount(screen);
  await act(async () => undefined);
  const rows = [...m.el.querySelectorAll<HTMLButtonElement>('li button')].filter((b) => b.textContent?.trim() === label);
  await act(async () => rows[0]?.click());
  m.unmount();
  return rows.length;
}

const LISTS = [['Any drill', <AnyDrill key="any" />], ['the Practice room', <Room key="room" />]] as const;

it.each(LISTS)('lists every drill once in %s', async (_name, screen) => {
  for (const d of DRILLS) if (d.kind !== 'none' && d.kind !== 'song') expect([d.label, await press(screen, d.label)]).toEqual([d.label, 1]);
});

it.each(LISTS)('starts a drill with nothing to set up straight from %s, outside the routine', async (_name, screen) => {
  for (const [label, drill] of [['Play it back', 'playback'], ['Chord type by ear', 'chordtype'], ['Next chord by ear', 'nextchord']] as const) {
    await press(screen, label);
    expect(location.pathname).toMatch(/practice$/);
    expect(getSessionPlan()).toMatchObject({ mode: 'task', free: true, tasks: [{ drill, title: label, seconds: 60 }] });
  }
});
