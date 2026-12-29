// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { Run } from '../plan/run';
import type { SessionPlan } from '../plan/session';
import type { LibraryState } from '../store/library';

const said: string[][] = [];
const prepared: string[] = [];
/** The last ask alone: it replaces the one before while the line list is still loading. */
let asked: string[] = [];
const recorded = new Set<string>(['tempo_up_to-84']);
let tempo: Promise<Record<string, unknown>> = Promise.resolve({});
vi.mock('../audio/coach', () => ({
  has: (key: string) => recorded.has(key),
  say: (keys: string[]) => (said.push(keys), 1),
  prepare: (lines: () => string[]) => void prepared.push(...(asked = lines())),
  stopCoach: () => undefined,
  sleepCoach: () => undefined,
  coachLeft: () => 0,
  dropUnsaid: () => undefined,
}));
vi.mock('../store/prefs', () => ({ appDb: () => Promise.reject(new Error('unused')), getPref: (key: string) => (key === 'tempo' ? tempo : Promise.resolve(undefined)) }));
vi.mock('../app/strumPatterns', () => ({ savedPatterns: () => Promise.resolve([]) }));
vi.mock('./metronome', () => ({ useDrillTempo: () => null }));
let sayIntro: (typeof import('./coachSpeech'))['sayIntro'];
let useCoach: (typeof import('./coachSpeech'))['useCoach'];
let tempoLine: (typeof import('./coachTempo'))['tempoLine'];
beforeEach(async () => {
  // `ahead` is module state: each case starts from none.
  vi.resetModules();
  ({ sayIntro, useCoach } = await import('./coachSpeech'));
  ({ tempoLine } = await import('./coachTempo'));
  said.length = prepared.length = 0;
});

const now = Date.now();
const clean = (bpm: number) => ({ bpm, outcome: 'clean', manual: false, at: now, score: 30 });
const runs = (...r: unknown[]) => (tempo = Promise.resolve({ 'timing:80': r }));
const timing = { id: 't1', drill: 'timing', seconds: 180, title: 'Down-up strum', tempo: 80 };
const plan = (before: object = { id: 't0', drill: 'changes', seconds: 60, title: 'G ↔ C' }) =>
  ({ mode: 'coached', tasks: [before, { ...timing }, { id: 't2', drill: 'none' }] }) as unknown as SessionPlan;
const run = { planAt: 0, at: 1, results: { t0: { outcome: 'done', seconds: 60 } } } as unknown as Run;
function Probe({ p, byEar = true }: { p: SessionPlan; byEar?: boolean }) {
  useCoach('rest', p, run, true, null, byEar);
  return null;
}
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
/** Rests before `p`'s second task, long enough for the read ahead unless `cut`. */
async function rest(p: SessionPlan, byEar = true, cut = false) {
  const view = mount(<Probe p={p} byEar={byEar} />);
  if (cut) view.unmount();
  await flush();
  if (!cut) view.unmount();
}
const intro = (p: SessionPlan) => (sayIntro(p, run, { status: 'loading' } as LibraryState, 'signedout'), said.pop());

describe('coach tempo lines', () => {
  it('says only a move the rules made, by its value where the voice has it', () => {
    expect(tempoLine({ bpm: 84, auto: true, why: 'up' })).toBe('tempo_up_to-84');
    expect(tempoLine({ bpm: 88, auto: true, why: 'up' })).toBe('tempo_up');
    expect(tempoLine({ bpm: 76, auto: true, why: 'down' })).toBe('tempo_down');
    for (const why of ['first', 'manual', 'hold', 'rust'] as const) expect(tempoLine({ bpm: 80, auto: why !== 'manual', why })).toBeNull();
  });

  it("adds the next drill's tempo move to its intro once, read at the rest before it", async () => {
    runs(clean(80), clean(80));
    const p = plan();
    await rest(p);
    expect(asked).toEqual(['intro_timing', 'tempo_up_to-84']);
    expect(intro(p)).toEqual(['intro_timing', 'tempo_up_to-84']);
    // Said once: the same task's intro again (a later session on the same plan) doesn't repeat it.
    expect(intro(p)).toEqual(['intro_timing']);
    // A miss eases it off; this voice has no sentence for 76, so it says the general line.
    runs(clean(80), { ...clean(80), outcome: 'miss', score: 10 });
    const eased = plan();
    await rest(eased);
    expect(intro(eased)).toEqual(['intro_timing', 'tempo_down']);
  });

  it('says nothing for a task changed since the rest', async () => {
    runs(clean(80), clean(80));
    const p = plan();
    await rest(p);
    expect(prepared).toContain('tempo_up_to-84');
    // The setup moved its tempo: a new task, so the move read for the old one isn't said.
    expect(intro({ ...p, tasks: p.tasks.map((t, i) => (i === 1 ? { ...t } : t)) })).toEqual(['intro_timing']);
  });

  it('says nothing off the mic, right after the same drill, for a rest cut short or a failed read', async () => {
    runs(clean(80), clean(80));
    let p = plan();
    await rest(p, false);
    expect(intro(p)).toEqual(['intro_timing']);
    // The drill just played keeps its runs under the same key: its write may not have landed yet.
    p = plan({ ...timing, id: 't0' });
    await rest(p);
    expect(intro(p)).toEqual(['intro_timing']);
    p = plan();
    await rest(p, true, true);
    expect(intro(p)).toEqual(['intro_timing']);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    tempo = Promise.reject(new Error('storage closed'));
    p = plan();
    await rest(p);
    expect(intro(p)).toEqual(['intro_timing']);
    expect(warn).toHaveBeenCalledWith('Coach voice: could not read the next tempo.', expect.any(Error));
    warn.mockRestore();
  });
});
