import { describe, expect, it } from 'vitest';
import { claimChords, claimDelta, claimFrom, journeyView, unclaim } from './journey';
import type { LibraryState } from '../store/library';
import type { DayLog, Task } from '../store/model';

const task = (id: string, chords: string[]): Task => ({ id, title: id, drill: 'changes', seconds: 60, note: '', chords });
const scored = (value: number) => ({ at: 0, seconds: 60, score: { text: `${value}`, fill: 0, value, unit: '/min' } });

const state = (chords: string[], days: DayLog[], knownChords: string[] | null = null): LibraryState => ({
  status: 'ready',
  error: null,
  routines: [{ id: 'r', name: 'Now', chords, tasks: [task('ad', ['D', 'A'])], createdAt: 0, updatedAt: 0 }],
  active: 'r',
  days: new Map(days.map((d) => [d.date, d])),
  history: [],
  undo: null,
  onboarding: null,
  quick: {},
  quickMinutes: 2,
  footageTakes: 0,
  knownChords,
  jotterOffered: null,
  film: null,
  finder: null,
  playback: null,
  quiz: null, earLog: {},
});

describe('Journey', () => {
  const now = new Date(2026, 11, 10, 19);

  it('asks where you are rather than guessing Module 1 when nothing names a course chord', () => {
    const v = journeyView(state([], []), now);
    expect(v.place).toBeNull();
    expect(v.modules.every((m) => m.state === 'later')).toBe(true);
  });

  it('judges a pair against the gate and lets it lapse after three weeks', () => {
    const at = (date: string, value: number) => journeyView(state(['D', 'A'], [{ date, marks: { ad: scored(value) } }]), now).modules[0];
    expect(at('2026-12-09', 31)?.skills.map((k) => k.state)).toEqual(['solid', 'solid']);
    expect(at('2026-12-09', 24)?.skills[1]).toMatchObject({ state: 'near', have: 24, need: 30 });
    expect(at('2026-11-01', 31)?.skills.map((k) => k.state)).toEqual(['lapsed', 'lapsed']);
  });

  it('marking a module known places you there, with its skills on your word', () => {
    const s = state(['D', 'A'], []);
    const v = journeyView({ ...s, knownChords: claimChords(s, 3) }, now);
    expect(v.place).toBe(3);
    expect(v.modules.map((m) => m.state)).toEqual(['done', 'done', 'now', 'later', 'later', 'later', 'later']);
    expect(v.modules[2]?.skills.every((k) => k.state === 'claimed')).toBe(true);
  });

  it('a claim on the last module covers its song and says which modules it marks', () => {
    const s = state(['D', 'A'], []);
    expect(claimFrom(s, 7)).toBe(2);
    expect(claimFrom(state([], []), 4)).toBe(1);
    const last = journeyView({ ...s, knownChords: claimChords(s, 7) }, now).modules[6];
    expect(last?.skills.map((k) => k.state).every((st) => st === 'claimed')).toBe(true);
    expect(last?.skills.at(-1)?.kind).toBe('song');
  });

  it('a song ticked by hand is not counted as played; a played or older mark is', () => {
    const song: Task = { id: 'bmr', title: 'Bad Moon Rising', drill: 'song', seconds: 141, note: '' };
    const songState = (mark: DayLog['marks'][string]) => {
      const s = state(['D', 'A'], [{ date: '2026-12-09', marks: { bmr: mark } }]);
      const r = s.routines[0];
      return journeyView({ ...s, routines: r ? [{ ...r, tasks: [...r.tasks, song] }] : [] }, now).modules[6]?.skills.at(-1)?.state;
    };
    expect(songState({ at: 0, seconds: 141, hand: true })).toBe('todo');
    expect(songState({ at: 0, seconds: 141 })).toBe('solid');
  });

  it('undoing a claim takes back only the chords it added', () => {
    const s = state(['D', 'A'], [], ['D', 'A']);
    const { next, added } = claimDelta(s, 3);
    expect(added).toEqual(['E', 'Em', 'Am']);
    // G was learned between the claim and its undo: it stays.
    expect(unclaim({ ...s, knownChords: [...next, 'G'] }, added)).toEqual(['D', 'A', 'G']);
  });
});
