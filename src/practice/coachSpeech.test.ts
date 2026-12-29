import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionPlan } from '../plan/session';
import { partLine } from '../drills/earPlan';
import type { Run } from '../plan/run';
import type { LibraryState } from '../store/library';
import { dateKey, DRILLS } from '../store/model';
import lines from '../../scripts/coach/lines.json';

const said: string[][] = [];
const recorded = new Set(['changes_pair-G-C']);
vi.mock('../audio/coach', () => ({ has: (key: string) => recorded.has(key), say: (keys: string[]) => (said.push(keys), 1), stopCoach: () => undefined }));
let owned = false;
afterEach(() => void (owned = false));
vi.mock('../account/deviceOwner', () => ({ deviceOwned: () => owned }));
const { sayIntro, spokenStreak } = await import('./coachSpeech');

const ago = (n: number) => dateKey(new Date(new Date().setDate(new Date().getDate() - n)));
const library = (days: string[], status = 'ready') => ({ status, days: new Map(days.map((date) => [date, { date, marks: { t: {} } }])) }) as unknown as LibraryState;

const plan = (mode: SessionPlan['mode'], drills: string[]) => ({ mode, tasks: drills.map((drill) => ({ drill })) }) as unknown as SessionPlan;
const run = (at: number, done = 0): Run => ({ planAt: 0, at, results: Object.fromEntries(Array.from({ length: done }, (_, i) => [`t${i}`, {}])) }) as Run;
const intro = (p: SessionPlan, r: Run, lib = library([], 'loading'), account: 'signedin' | 'signedout' = 'signedout') => (sayIntro(p, r, lib, account), said.pop());

describe('coach intro lines', () => {
  it('greets on a fresh first task only, by mode, and names the drill', () => {
    expect(intro(plan('coached', ['changes', 'none']), run(0))).toEqual(['session_start', 'intro_changes']);
    expect(intro(plan('quick', ['changes', 'none']), run(0))).toEqual(['quick_start', 'intro_changes']);
    // Resumed at the first task after a result: no second hello.
    expect(intro(plan('coached', ['changes', 'none']), run(0, 1))).toEqual(['intro_changes']);
  });

  it('welcomes a first-ever session and a return after a gap, only with the days read and no account here', () => {
    const hello = (lib: LibraryState, mode: SessionPlan['mode'] = 'coached', done = 0) => intro(plan(mode, ['changes', 'none']), run(0, done), lib)?.[0];
    expect([hello(library([])), hello(library([]), 'quick')]).toEqual(['first_run', 'first_run']);
    // One missed day is no gap to mention; two are.
    expect([0, 1, 2, 3, 30].map((n) => hello(library([ago(n)])))).toEqual(['session_start', 'session_start', 'session_start', 'returning', 'returning']);
    expect(hello(library([], 'loading'))).toBe('session_start');
    expect(hello(library([]), 'coached', 1)).toBe('intro_changes');
    // Signed in, the account can hold days this device hasn't got yet.
    for (const days of [[], [ago(9)]]) expect(intro(plan('coached', ['changes', 'none']), run(0), library(days), 'signedin')?.[0]).toBe('session_start');
    // Signed out again, or wrongly shown so, it can be missing them too.
    owned = true;
    expect([hello(library([])), hello(library([ago(9)]))]).toEqual(['session_start', 'session_start']);
  });

  it('counts today in the streak while its mark is still saving, and says none for a session that added nothing', () => {
    const after = (outcome: string, lib: LibraryState) => spokenStreak(lib, { results: { t: { outcome } } } as unknown as Run);
    expect(after('done', library([ago(1), ago(2)]))).toBe(3);
    expect(after('done', library([ago(0), ago(1), ago(2)]))).toBe(3);
    expect(after('skipped', library([ago(1), ago(2)]))).toBeNull();
    expect(after('done', library([ago(1)], 'loading'))).toBeNull();
  });

  it('flags the last task, and a timer-only task has its own intro', () => {
    expect(intro(plan('coached', ['changes', 'none']), run(1, 1))).toEqual(['last_task', 'intro_timer']);
    expect(intro(plan('coached', ['none']), run(0))).toEqual(['session_start', 'intro_timer']);
  });

  it('names a one-minute pair when the voice has that sentence, else says the drill', () => {
    const pair = (seconds: number, chords: string[]) => ({ mode: 'coached', tasks: [{ drill: 'changes', seconds, chords }] }) as unknown as SessionPlan;
    expect(intro(pair(60, ['G', 'C']), run(0, 1))).toEqual(['changes_pair-G-C']);
    expect(intro(pair(90, ['G', 'C']), run(0, 1))).toEqual(['intro_changes']);
    expect(intro(pair(60, ['C', 'G']), run(0, 1))).toEqual(['intro_changes']);
  });

  it("names the chord trainer's first shape when the voice has that sentence", () => {
    recorded.add('trainer_chord-Am');
    const shapes = (chords: string[]) => ({ mode: 'coached', tasks: [{ drill: 'trainer', chords }] }) as unknown as SessionPlan;
    expect(intro(shapes(['Am', 'C']), run(0, 1))).toEqual(['trainer_chord-Am']);
    expect(intro(shapes(['C', 'Am']), run(0, 1))).toEqual(['intro_trainer']);
    expect(intro(shapes([]), run(0, 1))).toEqual(['intro_trainer']);
  });

  it('opens ear training on what today asks, and never promises singing where the answer is tapped', () => {
    const ear = { mode: 'coached', tasks: [{ drill: 'ear', seconds: 300 }] } as unknown as SessionPlan;
    const at = Date.now() - 86400000;
    const opens = (step: number, status: 'ready' | 'loading' = 'ready') => intro({ ...ear, mode: 'task' }, run(0, 1), { ...library([], status), earLog: step ? { a: { at, kind: 'go', to: step } } : {} } as LibraryState);
    expect(opens(0)).toEqual(['intro_ear']);
    for (const key of Object.keys(lines.lines).filter((k) => k.startsWith('ear_'))) recorded.add(key);
    expect(opens(7, 'loading')).toEqual(['intro_ear']);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((step) => opens(step)).flat()).toEqual(['ear_about', 'ear_note', 'ear_fifth', 'ear_fourth', 'ear_tell', 'ear_octave', 'ear_three', 'ear_test']);
    for (const key of ['ear_tell', 'ear_three', 'ear_test'] as const) expect(lines.lines[key].join(' ')).not.toMatch(/\bsing\b|hum\b/i);
    expect(partLine({ kind: 'tune' })).toBe('ear_tune');
    expect(Object.keys(lines.lines)).toContain('ear_tune');
  });

  it('has a line for every drill a task can hold', () => {
    for (const { kind } of DRILLS) expect(Object.keys(lines.lines)).toContain(kind === 'none' ? 'intro_timer' : `intro_${kind}`);
  });
});
