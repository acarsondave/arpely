import { describe, expect, it } from 'vitest';
import { addRun, countOutcome, KEEP, MAX_BPM, MIN_BPM, pickTempo, RUST_MS, scoreRef, STEP, type TempoRun } from './tempo';

const NOW = 1_800_000_000_000;
const run = (bpm: number, outcome: TempoRun['outcome'], manual = false, ago = 60_000): TempoRun => ({ bpm, outcome, manual, at: NOW - ago });

describe('pickTempo', () => {
  it('starts at the drill tempo with nothing played', () => {
    expect(pickTempo([], 70, NOW)).toEqual({ bpm: 70, auto: false, why: 'first' });
  });

  it('climbs one step only after two clean runs at the same tempo', () => {
    expect(pickTempo([run(70, 'clean')], 70, NOW).bpm).toBe(70);
    expect(pickTempo([run(70, 'clean'), run(70, 'clean')], 70, NOW)).toEqual({ bpm: 70 + STEP, auto: true, why: 'up' });
    // Clean at two different tempos is not a streak at either.
    expect(pickTempo([run(66, 'clean'), run(70, 'clean')], 70, NOW).why).toBe('hold');
  });

  it('eases off one step after a miss, and a run that told nothing does not break the read', () => {
    expect(pickTempo([run(70, 'clean'), run(74, 'miss')], 70, NOW)).toEqual({ bpm: 70, auto: true, why: 'down' });
    expect(pickTempo([run(74, 'miss'), run(74, 'none')], 70, NOW).bpm).toBe(70);
    expect(pickTempo([run(70, 'clean'), run(70, 'none'), run(70, 'clean')], 70, NOW).why).toBe('up');
  });

  it('does not mark a tempo no scored run chose (a drill that never scores)', () => {
    expect(pickTempo([run(60, 'none'), run(60, 'none')], 60, NOW)).toEqual({ bpm: 60, auto: false, why: 'hold' });
  });

  it('keeps a hand-set tempo whatever happened on that run', () => {
    expect(pickTempo([run(70, 'clean'), run(70, 'clean'), run(90, 'miss', true)], 70, NOW)).toEqual({ bpm: 90, auto: false, why: 'manual' });
  });

  it('starts a cold return one step under the last tempo, even a hand-set one', () => {
    expect(pickTempo([run(80, 'clean', true, RUST_MS + 1)], 70, NOW)).toEqual({ bpm: 80 - STEP, auto: true, why: 'rust' });
  });

  it('stays inside the metronome range', () => {
    expect(pickTempo([run(MAX_BPM, 'clean'), run(MAX_BPM, 'clean')], 70, NOW).bpm).toBe(MAX_BPM);
    expect(pickTempo([run(MIN_BPM, 'miss')], 70, NOW).bpm).toBe(MIN_BPM);
  });
});

describe('runs and outcomes', () => {
  it('remembers only the last few runs', () => {
    let runs: TempoRun[] = [];
    for (let i = 0; i < KEEP + 3; i++) runs = addRun(runs, run(60 + i, 'clean'));
    expect(runs).toHaveLength(KEEP);
    expect(runs[0]?.bpm).toBe(63);
  });

  it('judges a counted run against the last one at its tempo', () => {
    const at = { score: 20, slower: false };
    expect(countOutcome(undefined, at)).toBe('none');
    expect(countOutcome(0, at)).toBe('none');
    expect(countOutcome(12, undefined)).toBe('clean');
    expect(countOutcome(20, at)).toBe('clean');
    expect(countOutcome(17, at)).toBe('none');
    expect(countOutcome(15, at)).toBe('miss');
  });

  it('eases off when a step up collapses, instead of calling the first run there clean', () => {
    let runs: TempoRun[] = [{ ...run(70, 'clean'), score: 30 }, { ...run(70, 'clean'), score: 30 }];
    expect(pickTempo(runs, 70, NOW).bpm).toBe(74);
    const ref = scoreRef(runs, 74);
    expect(ref).toEqual({ score: 30, slower: true });
    runs = addRun(runs, { ...run(74, countOutcome(10, ref)), score: 10 });
    expect(pickTempo(runs, 70, NOW)).toMatchObject({ bpm: 70, why: 'down' });
    // Holding most of the slower count at the new tempo is a clean first run there.
    expect(countOutcome(28, ref)).toBe('clean');
  });
});
