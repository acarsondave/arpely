import { describe, expect, it } from 'vitest';
import { asSpiderConfig, bestClean, freshRun, hearSpider, notesPerMin, pauseRun, retune, runEvenness, SPIDER_START, spiderSequence, type Run, type SpiderConfig } from './spider';

const seq = spiderSequence(1);
const RAMP: Pick<SpiderConfig, 'click' | 'ramp'> = { click: true, ramp: true };
/** Plays `count` of the sequence's notes from where the run stands, `gap` seconds apart (0: on the run's click), skipping the listed indexes. */
function play(run: Run, count: number, gap = 1, cfg = RAMP, skip: number[] = []) {
  let r = run;
  let t = 0;
  for (let i = 0; i < count; i++) {
    t += gap || 60 / r.tempo;
    if (skip.includes(i)) continue;
    r = hearSpider(seq, r, (seq[(run.at + i) % seq.length] as { midi: number }).midi, t, cfg);
  }
  return r;
}

describe('spider', () => {
  it('climbs low E to high e with fingers 1-4, then comes back down with 4-1', () => {
    expect(seq).toHaveLength(48);
    expect(seq.slice(0, 5).map((x) => [x.s, x.f, x.midi])).toEqual([[5, 1, 41], [5, 2, 42], [5, 3, 43], [5, 4, 44], [4, 1, 46]]);
    expect(seq.slice(20, 28).map((x) => x.finger)).toEqual([1, 2, 3, 4, 4, 3, 2, 1]);
    expect(seq[47]).toMatchObject({ s: 5, f: 1 });
  });

  it('scores even clean bars and loops past the end of the sequence', () => {
    const r = play(freshRun(60), 52, 1, { click: true, ramp: false });
    expect(r.at).toBe(52);
    expect(r.bars).toHaveLength(13);
    expect(r.bars.every((b) => b.clean && b.even === 100 && b.played === 60)).toBe(true);
  });

  it('passes over a missed note: the bar is not clean, the run carries on', () => {
    const r = play(freshRun(60), 8, 1, RAMP, [2]);
    expect(r.at).toBe(8);
    expect(r.bars.map((b) => b.clean)).toEqual([false, true]);
    expect(r.streak).toBe(1);
  });

  it('passes over notes across a bar line', () => {
    const r = play(freshRun(60), 8, 1, RAMP, [3, 4]);
    expect(r.at).toBe(8);
    expect(r.bars.map((b) => b.clean)).toEqual([false, false]);
  });

  it('with the click on, a bar played well off its tempo is not clean and does not ramp', () => {
    const r = play(freshRun(60), 16, 0.5);
    expect(r.bars.every((b) => !b.clean && b.played === 120)).toBe(true);
    expect(r.tempo).toBe(60);
    expect(bestClean(r)).toBeNull();
  });

  it('leaves a stop out of the timing', () => {
    let r = play(freshRun(60), 2);
    r = hearSpider(seq, r, 43, 8, RAMP);
    r = hearSpider(seq, r, 44, 9, RAMP);
    expect(r.bars[0]).toMatchObject({ clean: true, even: 100, played: 60 });
  });

  it('ignores a stray note and a double pick', () => {
    let r = play(freshRun(60), 2);
    r = hearSpider(seq, r, 70, 2.5, RAMP);
    r = hearSpider(seq, r, 42, 2.6, RAMP);
    expect(r.at).toBe(2);
    expect(r.heard).toBe(2);
  });

  it('takes a note ahead as a skip only once there was time to play those between', () => {
    // Two ahead a tenth of a beat after the last note: a slip onto the wrong fret, not two notes gone.
    let r = hearSpider(seq, play(freshRun(60), 1), 43, 1.1, RAMP);
    expect(r.at).toBe(1);
    // A second on, the one between was dropped. Two ahead needs 2.5 half-beat gaps (1.25 s at 60): at 1 s on it's
    // a slip, at 1.5 s two dropped.
    r = hearSpider(seq, r, 43, 2, RAMP);
    expect([r.at, hearSpider(seq, r, 47, 3, RAMP).at, hearSpider(seq, r, 47, 3.5, RAMP).at]).toEqual([3, 3, 6]);
  });

  it('counts the repeated note at the top turnaround', () => {
    const r = play(freshRun(60), 26);
    expect(r.at).toBe(26);
    expect(r.bars.every((b) => b.clean)).toBe(true);
  });

  it('ramps the click after four clean bars in a row, only with click and ramp on', () => {
    const r = play(freshRun(60), 48, 0);
    expect(r.steps).toEqual([[0, 60], [4, 64], [8, 68], [12, 72]]);
    expect(bestClean(r)).toBe(68);
    expect(play(freshRun(60), 16, 1, { click: false, ramp: true }).tempo).toBe(60);
    expect(play(freshRun(60), 16, 1, { click: true, ramp: false }).tempo).toBe(60);
  });

  it('a pause drops the timing, not the notes', () => {
    const r = pauseRun(play(freshRun(60), 2));
    const done = play(r, 2);
    expect(done.bars[0]).toMatchObject({ clean: true, even: null });
  });

  it('uses the played tempo for the best without the click, and reports nothing before a clean bar', () => {
    const r = play(freshRun(60), 8, 0.75, { click: false, ramp: false });
    expect(bestClean(r)).toBe(80);
    expect(bestClean(freshRun(60))).toBeNull();
    expect(runEvenness(r)).toBe(100);
    expect(notesPerMin(10, 4)).toBeNull();
    expect(notesPerMin(30, 10)).toBe(180);
  });

  it('takes a tempo set mid-run as a step, one per bar, and judges the best by whether the click sounded', () => {
    const r = play(freshRun(60), 4, 1, { click: true, ramp: false });
    expect(retune(retune(r, 64), 68).steps).toEqual([[0, 60], [1, 68]]);
    expect(retune(retune(r, 64), 60).steps).toEqual([[0, 60], [1, 60]]);
    expect(retune(freshRun(60), 52).steps).toEqual([[0, 52]]);
    // Clean at the click's 60, then clean without it at a played 80: the best is the faster.
    const off = play({ ...r, lead: null, times: r.times.map(() => null) }, 4, 0.75, { click: false, ramp: false });
    expect(off.bars.map((b) => b.clicked)).toEqual([true, false]);
    expect(bestClean(off)).toBe(80);
  });

  it('reads a stored setup back, falling back on anything unknown', () => {
    expect(asSpiderConfig(undefined)).toEqual(SPIDER_START);
    expect(asSpiderConfig({ fret: 5, bpm: 999, click: false, ramp: true })).toEqual({ fret: 5, bpm: 160, click: false, ramp: true });
    expect(asSpiderConfig({ fret: 2, bpm: 'x' })).toEqual(SPIDER_START);
  });
});
