import { describe, expect, it } from 'vitest';
import { appRouteOf } from '../app/paths';
import { DESK_NAV, matchRoute, ROUTES } from '../app/router';
import { library, type LibraryState } from '../store/library';
import type { DayLog, Task } from '../store/model';
import { nextPair, openingPair, pairPlan, roomChords, type Pair } from './room';

const change = (id: string, a: string, b: string): Task => ({ id, title: `${a} to ${b}`, drill: 'changes', seconds: 60, note: '', chords: [a, b] });
const day = (date: string, scores: Record<string, number>): [string, DayLog] => [
  date,
  { date, marks: Object.fromEntries(Object.entries(scores).map(([id, value]) => [id, { at: 1, score: { text: `${value}/min`, fill: 1, value, unit: '/min' } }])) },
];
const lib = (tasks: Task[] | null, over: Partial<LibraryState> = {}): LibraryState => ({
  ...library.get(),
  status: 'ready',
  routines: tasks ? [{ id: 'r', name: 'R', chords: ['A', 'D', 'E'], tasks, createdAt: 1, updatedAt: 1 }] : [],
  active: tasks ? 'r' : null,
  knownChords: null,
  onboarding: null,
  days: new Map(),
  ...over,
});

describe('the practice room opens on', () => {
  const tasks = [change('ad', 'A', 'D'), change('de', 'D', 'E')];

  it('the slowest change by its last count, not its best or its oldest', () => {
    const days = new Map([day('2026-12-01', { ad: 12, de: 30 }), day('2026-12-02', { ad: 28, de: 21 })]);
    expect(openingPair(lib(tasks, { days }))).toEqual({ pair: ['D', 'E'], perMin: 21 });
  });

  it('the first two chords, with no number, before anything is counted', () => {
    expect(openingPair(lib(tasks))).toEqual({ pair: ['A', 'D'] });
  });

  it('a playable pair with an empty routine, no routine or an unreadable library', () => {
    expect(openingPair(lib([])).pair).toEqual(['A', 'D']);
    expect(openingPair(lib(null)).pair).toEqual(['E', 'A']);
    expect(openingPair(lib(null, { status: 'failed' })).pair).toEqual(['E', 'A']);
  });

  it('chords it can draw, falling back to the starter set', () => {
    expect(roomChords(lib(null, { knownChords: ['G', 'Csus9', 'C'] }))).toEqual(['G', 'C']);
    expect(roomChords(lib(null, { knownChords: ['G', 'Csus9'] }))).toContain('Em');
  });
});

describe('choosing a pair', () => {
  it('visits every pair before one comes back', () => {
    const seen = new Set<string>();
    let pair: Pair = ['D', 'A'];
    for (let i = 0; i < 6; i++) seen.add([...(pair = nextPair(['A', 'D', 'E', 'G'], pair))].sort().join());
    expect(seen.size).toBe(6);
  });

  it('starts a free minute that ticks nothing', () => {
    expect(pairPlan(['A', 'D'], 5)).toMatchObject({ free: true, routineId: '', tasks: [{ drill: 'changes', seconds: 60, chords: ['A', 'D'] }] });
  });
});

describe('the room route', () => {
  it('is a page the app and the Worker know, lit as Practice in the sidebar', () => {
    expect(matchRoute('/practice/free')).toBe(ROUTES.room);
    expect(appRouteOf('/app/practice/free')).toBe('room');
    expect(ROUTES.room.under).toBe('practice');
    expect(DESK_NAV).toContain(ROUTES.practice);
  });
});
