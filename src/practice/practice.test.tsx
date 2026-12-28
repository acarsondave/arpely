import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { newRun, settle } from '../plan/run';
import type { SessionPlan } from '../plan/session';
import type { Task } from '../store/model';
import { Empty, Intro, Resume, Rest, Summary } from './Coach';
import { PreviewGlyph, TaskCue } from './frame';
import { endOf, keptScores, openingStage } from './Practice';
import { leaveAfterTake, singleClose } from './leaving';
import { Timed } from './Timed';
import { DrillBody } from './drill';
import { Result, ResultActions } from './result';
import { Setup } from './setup';

// `view.desk` flips the screens to desktop, where the key hints show; `view.bound` collects what they bind.
const view = vi.hoisted(() => ({ desk: false, rec: false, bound: new Set<string>() }));
vi.mock('./film', async (real) => ({ ...(await real<object>()), useRec: () => (view.rec ? { seconds: 5, saving: false, stop: async () => true } : null) }));
vi.mock('../ui/media', () => ({ BP: {}, useMedia: () => false, useDesktop: () => view.desk, useFullNav: () => false, useDeskStep: () => 0, useShortPhone: () => false, motionTiming: () => ({ duration: 0, easing: 'linear' }) }));
vi.mock('../app/shortcuts', () => ({
  useShortcuts: (map: Record<string, unknown>) => Object.entries(map).forEach(([k, run]) => run && view.bound.add(k)),
}));
vi.mock('../ui/InfoTip', () => ({ InfoTip: ({ label }: { label?: string }) => <button type="button" aria-label={label} /> }));
vi.mock('../app/utilities', () => ({ useCapo: () => 0 }));
vi.mock('../app/guitarPitch', async (orig) => ({ ...(await orig<typeof import('../app/guitarPitch')>()), useGuitarPitch: () => ({ up: 0, refHz: 440 }) }));
vi.mock('../app/GuitarTag', () => ({ GuitarTag: () => null }));

const noop = () => undefined;
const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe('drill results', () => {
  it('keeps a withheld run out of the best: grey number, reason inline, no filled track', () => {
    const out = html(<Result kind="withheld" value={3} sr="" />);
    expect(out).toContain('Too quiet to count');
    expect(out).toContain('text-label3');
  });

  it('shows a first run as the number alone and a zero run as what the mic heard', () => {
    expect(html(<Result kind="first" value={7} sr="" />)).not.toContain('Trophy');
    expect(html(<Result kind="zero" value={0} sr="" />)).toContain('None heard');
  });

  it('counts down to the next task on a coached result, and says so to a screen reader', () => {
    const out = html(<ResultActions coached next="Strumming" left={5} of={8} onAgain={noop} onNext={noop} onSkip={noop} />);
    expect(out).toContain('Strumming');
    expect(out).toContain('Starts by itself in 5 seconds');
  });
});

describe('live drill frame', () => {
  const body = (fx: 'listening' | 'heard' | 'wrong') =>
    html(<DrillBody target="G" label="G chord" fx={fx} beat={1} heardAs="C" live count={4} best={9} last={6} sr="" />);

  it('shows a wrong answer as a struck chip and never marks the target wrong', () => {
    const out = body('wrong');
    expect(out).toContain('<s');
    expect(out).not.toContain('data-fx="wrong"');
  });

  it('lights the target when it is heard', () => {
    expect(body('heard')).toContain('data-fx="heard"');
  });
});

describe('session summary', () => {
  const task = (id: string): Task => ({ id, title: id, drill: 'none', seconds: 60, note: '' });
  const tasks: [Task, Task, Task] = [task('Changes'), task('Song'), task('Scales')];
  const plan: SessionPlan = { mode: 'coached', routineId: 'r', routineName: 'R', tasks, createdAt: 1 };
  let run = newRun(plan);
  run = settle(run, tasks[0], { outcome: 'counted', seconds: 60, score: { value: '26', unit: '/min', best: true } });
  run = settle(run, tasks[1], { outcome: 'done', seconds: 295 });
  run = settle(run, tasks[2], { outcome: 'skipped', seconds: 0 });
  const out = html(<Summary plan={plan} run={run} streak={3} seconds={355} note={null} onDone={noop} />);
  const row = (title: string) => new RegExp(`<li(?:(?!</li>).)*>${title}<(?:(?!</li>).)*</li>`).exec(out)?.[0] ?? '';

  it('shows a scored row as its number with the unit beside it, and a trophy on a new best', () => {
    expect(row('Changes')).toMatch(/>26<span[^>]*>\/min<\/span>/);
    expect(row('Changes')).toContain('aria-label="New best"');
    expect(out).toContain('One new best.');
  });

  it('shows a run on the clock alone as its time, and a skip as nothing', () => {
    expect(row('Song')).toContain('aria-label="played, timed"');
    expect(row('Song')).toContain('>4:55<');
    expect(row('Song')).not.toContain('New best');
    expect(row('Scales')).toContain('aria-label="skipped, not counted"');
    expect(row('Scales')).not.toMatch(/class="num/);
  });
});

describe('a session with no drills', () => {
  it('says so, with the way to fill the routine', () => {
    const out = html(<Empty routine="Module 6" onDone={noop} onEdit={noop} />);
    expect(out).toContain('No drills in this routine yet');
    expect(out).toContain('Edit routine');
  });
});

describe('coach intro', () => {
  const pair = (id: string, chords: string[]): Task => ({ id, title: chords.join(' ↔ '), drill: 'changes', seconds: 60, note: '', chords, group: 'Module 6 Changes' });
  const plan: SessionPlan = { mode: 'coached', routineId: 'm6', routineName: 'Module 6 routine', tasks: [pair('a', ['G', 'C']), pair('b', ['G', 'D'])], createdAt: 1 };
  const intro = (count: number) =>
    html(<Intro plan={plan} run={{ ...newRun(plan), at: 1 }} count={count} hint={false} voice={{ on: true, toggle: noop }} onDismissHint={noop} onExit={noop} />);

  it('lets the beats travel while the coach talks, then lights them one by one', () => {
    expect(intro(0)).toContain('Starting soon');
    expect(intro(0).match(/is-travel/g)).toHaveLength(3);
    expect(intro(2)).toContain('Starting in 2');
    expect(intro(2).match(/is-lit/g)).toHaveLength(2);
  });

  it('names the split task, not the pair in hand', () => {
    expect(intro(0)).toContain('Module 6 Changes</h1>');
    expect(intro(0)).toContain('Up next: Module 6 Changes, G to D.');
  });
});

describe('task cue', () => {
  const task = (title: string): Task => ({ id: 'x', title, drill: 'none', seconds: 300, note: 'Frets 1-2-3-4, every string, up and back' });

  it('draws a spider walk, and nothing for a task with no picture', () => {
    const spider = html(<TaskCue task={task('Spider walk')} big={false} />);
    expect(spider).toContain('aria-label="Fingers 1 to 4 on frets 1 to 4');
    expect(html(<TaskCue task={task('Scales')} big={false} />)).toBe('');
  });

  it('keeps the note off the intro, the rest and the timer, one tap away where the task is in hand', () => {
    const own = { ...task('Spider walk'), chords: undefined };
    const plan: SessionPlan = { mode: 'coached', routineId: 'r', routineName: 'R', tasks: [own], createdAt: 1 };
    const voice = { on: true, toggle: noop };
    const screens = {
      intro: html(<Intro plan={plan} run={newRun(plan)} count={0} hint={false} voice={voice} onDismissHint={noop} onExit={noop} />),
      rest: html(<Rest plan={plan} run={newRun(plan)} left={9} total={10} voice={voice} onSkip={noop} onExit={noop} />),
      timer: html(<Timed task={own} uncounted={false} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />),
    };
    for (const page of Object.values(screens)) {
      expect(page).not.toContain('every string, up and back<');
      expect(page).toContain('Spider walk');
      expect(page).toContain('Fingers 1 to 4');
    }
    expect(Object.values(screens).map((page) => page.includes('aria-label="Your note"'))).toEqual([true, false, true]);
    // Filming puts its pill where the title was; the note stays in reach.
    view.rec = true;
    const filmed = html(<Timed task={own} uncounted={false} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
    view.rec = false;
    expect(filmed).toContain('Stop recording');
    expect(filmed).toContain('aria-label="Your note"');
  });

  it('names the task a session stopped at, on the phone too', () => {
    const plan: SessionPlan = { mode: 'coached', routineId: 'r', routineName: 'R', tasks: [{ ...task('Strum timing'), chords: undefined }], createdAt: 1 };
    const page = html(<Resume plan={plan} run={newRun(plan)} onResume={noop} onRestart={noop} onExit={noop} />);
    expect(page).toContain('Strum timing');
    expect(page).toContain('aria-label="Your note"');
  });
});

describe('key hints', () => {
  const KEY: Record<string, string> = { Esc: 'Escape', Enter: 'Enter', Space: 'Space' };
  const task: Task = { id: 'a', title: 'Changes', drill: 'none', seconds: 60, note: '', chords: ['G', 'C'] };
  const plan: SessionPlan = { mode: 'coached', routineId: 'r', routineName: 'R', tasks: [task, { ...task, id: 'b' }], createdAt: 1 };
  const run = newRun(plan);
  const voice = { on: true, toggle: noop };
  const screens = {
    intro: <Intro plan={plan} run={run} count={0} hint={false} voice={voice} onDismissHint={noop} onExit={noop} />,
    rest: <Rest plan={plan} run={run} left={10} total={15} voice={voice} onSkip={noop} onExit={noop} />,
    resume: <Resume plan={plan} run={{ ...run, at: 1 }} onResume={noop} onRestart={noop} onExit={noop} />,
    summary: <Summary plan={plan} run={run} streak={1} seconds={60} note={null} onDone={noop} />,
    empty: <Empty routine="R" onDone={noop} onEdit={noop} />,
    timed: <Timed task={task} uncounted={false} coached nextLabel="Rest" onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />,
  };

  // A hint that names a key nothing listens for is a promise the screen breaks (design review D1).
  it.each(Object.entries(screens))('binds every key the %s screen names', (_, screen) => {
    view.desk = true;
    view.bound.clear();
    const shown = [...html(screen).matchAll(/<kbd[^>]*>([^<]+)<\/kbd>/g)].map((m) => m[1] ?? '');
    view.desk = false;
    expect(shown.length).toBeGreaterThan(0);
    for (const k of shown) expect(view.bound, `${k} is shown but not bound`).toContain(KEY[k] ?? k.toLowerCase());
  });
});

// Quick is the coached session on the ticked tasks only, so it opens as Coached does.
describe('a Quick session', () => {
  it('opens on the coached stages: the intro, or the resume once it has progress', () => {
    const t = { id: 't', title: 'Changes', drill: 'changes' as const, seconds: 60, note: '' };
    const plan = { mode: 'quick' as const, routineId: 'r', routineName: 'R', tasks: [t, { ...t, id: 'u' }], createdAt: 1 };
    expect(openingStage(plan, { planAt: 1, at: 0, results: {} })).toBe('intro');
    expect(openingStage(plan, { planAt: 1, at: 1, results: { t: { outcome: 'done', seconds: 60 } } })).toBe('resume');
  });
});

describe('ending a session early with End or Esc still writes a played task to today’s log', () => {
  const t = { id: 't', title: 'Changes', drill: 'changes' as const, seconds: 60, note: '' };
  const plan = (mode: 'coached' | 'task') => ({ mode, routineId: 'r', routineName: 'R', tasks: [t, { ...t, id: 'u' }], createdAt: 1 });
  it('restores a run with its kept takes as numbers, so a weaker retry after a reload stays out', () => {
    const results = {
      a: { outcome: 'done' as const, seconds: 60, score: { value: '26', unit: '/min' } },
      b: { outcome: 'done' as const, seconds: 60 },
      c: { outcome: 'done' as const, seconds: 60, score: { value: '', unit: '/min' } },
    };
    expect([...keptScores({ planAt: 1, at: 0, results })]).toEqual([['a', { value: 26, unit: '/min' }]]);
  });

  it('keeps the grades and the Matching a run was counted on', () => {
    const results = { a: { outcome: 'done' as const, seconds: 60, score: { value: '3', unit: '/min', reps: 'ccp', matching: 'strict' as const, topClean: 4 } } };
    expect([...keptScores({ planAt: 1, at: 0, results })]).toEqual([['a', { value: 3, unit: '/min', reps: 'ccp', matching: 'strict', topClean: 4 }]]);
  });

  it('counts the task in hand when its result counts, and closes a single task instead of summing it up', () => {
    const played = { planAt: 1, at: 0, results: { t: { outcome: 'done' as const, seconds: 60 } } };
    expect(endOf(plan('coached'), played)).toEqual({ mark: 't', then: 'summary' });
    expect(endOf(plan('task'), played)).toEqual({ mark: 't', then: 'close' });
    expect(endOf(plan('coached'), { ...played, results: { t: { outcome: 'skipped' as const, seconds: 5 } } }).mark).toBeNull();
    expect(endOf(plan('coached'), { planAt: 1, at: 0, results: {} })).toEqual({ mark: null, then: 'leave' });
  });

  it('lets you leave a single task when today’s save keeps failing, and never writes or leaves twice', async () => {
    const save = vi.fn(() => Promise.reject(new Error('full')));
    const leave = vi.fn();
    const note = vi.fn();
    const close = singleClose(save, leave, note);
    await Promise.all([close('t'), close('t')]);
    expect([save.mock.calls.length, leave.mock.calls.length, note.mock.calls.length]).toEqual([1, 0, 1]);
    await close('t');
    expect([save.mock.calls.length, leave.mock.calls.length]).toEqual([1, 1]);
    const esc = singleClose(save, leave, note);
    await esc('t', true);
    expect(leave).toHaveBeenCalledTimes(2);
  });

  it('leaves once for any number of Closes during a take’s save, and frees Close when the take isn’t kept', async () => {
    const leave = leaveAfterTake();
    let answer: (kept: boolean) => void = noop;
    const stop = vi.fn(() => new Promise<boolean>((r) => (answer = r)));
    const go = vi.fn();
    leave(stop, go);
    leave(stop, go);
    answer(true);
    await new Promise((r) => setTimeout(r));
    expect([stop.mock.calls.length, go.mock.calls.length]).toEqual([1, 1]);
    leave(stop, go);
    answer(false);
    await new Promise((r) => setTimeout(r));
    leave(stop, go);
    expect([stop.mock.calls.length, go.mock.calls.length]).toEqual([3, 1]);
  });

  it('still leaves, to write the mark, when a take isn’t kept after the session is gone', async () => {
    const go = vi.fn();
    leaveAfterTake()(() => Promise.resolve(false), go, () => true);
    await new Promise((r) => setTimeout(r));
    expect(go).toHaveBeenCalledTimes(1);
  });
});

describe('setup scaffold', () => {
  it('puts Start under the options and shows an error above it', () => {
    const out = html(<Setup title="Trainer" form={<p>options</p>} preview={<PreviewGlyph label="G chord">G</PreviewGlyph>} error={<p>Pick a chord</p>} onStart={noop} onClose={noop} />);
    expect(out.indexOf('options')).toBeLessThan(out.indexOf('Pick a chord'));
    expect(out.indexOf('Pick a chord')).toBeLessThan(out.indexOf('Start'));
  });
});
