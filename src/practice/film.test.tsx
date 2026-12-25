import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SessionPlan } from '../plan/session';
import type { FilmSchedule } from '../store/prefTypes';
import type { Task } from '../store/model';
import { Filming, laneOf } from './film';

// The gate as the session meets it: the library and both prefs, with the sheet reduced to its title.
const at = vi.hoisted(() => ({
  film: 'on' as 'on' | 'off',
  status: 'ready',
  schedule: { mode: 'every', days: [false, false, false, false, false, false, false] } as FilmSchedule,
  known: true,
}));
vi.mock('../store/library', () => ({ library: {}, useLibrary: () => ({ film: at.film, status: at.status }) }));
vi.mock('../app/camera', () => ({
  schedulePref: { use: () => at.schedule, useKnown: () => at.known },
  skippedPref: { use: () => '', useKnown: () => at.known },
}));
vi.mock('../ui/parts', () => ({ Overlay: ({ title }: { title: string }) => <p>{title}</p> }));
vi.mock('../ui/media', () => ({ BP: {}, useMedia: () => false, useDesktop: () => false }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: () => undefined }));

const task = (drill: Task['drill']): Task => ({ id: drill, title: drill, drill, seconds: 60, note: '' });
const plan = (...drills: Task['drill'][]): SessionPlan => ({ mode: 'task', routineId: 'r', routineName: 'R', tasks: drills.map(task), createdAt: 0 });
const asks = () => renderToStaticMarkup(<Filming plan={plan('changes')}>x</Filming>).includes('Film today?');

describe('Filming', () => {
  it('asks on a filming day, and never on Manual, with filming off, or before the prefs are read', () => {
    Object.assign(at, { film: 'on', status: 'ready', known: true, schedule: { ...at.schedule, mode: 'every' } });
    expect(asks()).toBe(true);
    at.schedule = { ...at.schedule, mode: 'manual' };
    expect(asks()).toBe(false);
    at.schedule = { ...at.schedule, mode: 'every' };
    at.film = 'off';
    expect(asks()).toBe(false);
    at.film = 'on';
    at.known = false;
    expect(asks()).toBe(false);
    at.known = true;
    at.status = 'loading';
    expect(asks()).toBe(false);
  });

  it('files song-session clips under Songs', () => {
    expect(laneOf(plan('changes', 'song'))).toBe('songs');
    expect(laneOf(plan('changes'))).toBeUndefined();
  });
});
