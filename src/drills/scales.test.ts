import { describe, expect, it } from 'vitest';
import { heardIn, picked } from '../audio/pluck.fixture';
import { cleanOf, evenness, freshPass, gapsOf, hear, nextPass, positionRun, SCALE_START, scaleSequence, spotName, type ScaleConfig } from './scales';

/** The drill's grading of a played run, heard through the note listener. */
function grade(cfg: ScaleConfig, played: readonly number[], sec = 0.5, cents = 0) {
  const { seq } = scaleSequence(cfg);
  let pass = freshPass(seq.length);
  const kinds: string[] = [];
  for (const note of heardIn(picked(played.map((m) => m + cents / 100), sec))) {
    if (pass.at >= seq.length) break;
    const h = hear(seq, pass, note.midi, note.at);
    kinds.push(h.kind);
    pass = h.pass;
  }
  return { seq, pass, kinds };
}

const AM_PENT: ScaleConfig = SCALE_START;
const notes = (cfg: ScaleConfig) => scaleSequence(cfg).seq.map((x) => x.midi);

describe('Scale positions', () => {
  it('lays A minor pentatonic out as the position-1 box at the fifth fret', () => {
    const { spots, lo } = positionRun(AM_PENT);
    expect(lo).toBe(5);
    expect(spots.map((x) => [x.s, x.f, spotName(x)])).toEqual([[5, 5, 'A'], [5, 8, 'C'], [4, 5, 'D'], [4, 7, 'E'], [3, 5, 'G'], [3, 7, 'A'], [2, 5, 'C'], [2, 7, 'D'], [1, 5, 'E'], [1, 8, 'G'], [0, 5, 'A'], [0, 8, 'C']]);
  });

  it('keeps every scale degree in order in every scale, key and position, within a playable span', () => {
    for (const scale of ['major', 'minpent', 'minor'] as const)
      for (const key of ['C', 'D', 'E', 'G', 'A'] as const)
        for (const position of [1, 2, 3, 4, 5]) {
          const { spots, lo } = positionRun({ scale, key, position });
          expect(spots.length, `${key} ${scale} ${position}`).toBeGreaterThanOrEqual(scale === 'minpent' ? 11 : 15);
          const frets = spots.map((x) => x.f);
          expect(Math.min(...frets)).toBeGreaterThanOrEqual(Math.max(0, lo - 1));
          expect(Math.max(...frets)).toBeLessThanOrEqual(lo + 4);
          spots.slice(1).forEach((x, i) => expect(x.midi - (spots[i] as { midi: number }).midi).toBeLessThanOrEqual(3));
        }
  });

  it('goes up then back down without the top note twice', () => {
    const up = notes(AM_PENT);
    const both = notes({ ...AM_PENT, down: true });
    expect(both).toEqual([...up, ...up.slice(0, -1).reverse()]);
    expect(notes({ ...AM_PENT, up: false, down: true })).toEqual([...up].reverse());
  });
});

describe('Scales, heard through the note listener', () => {
  it('credits an in-tune run, every note clean', () => {
    const { seq, pass } = grade(AM_PENT, notes(AM_PENT));
    expect(cleanOf(pass)).toBe(seq.length);
  });

  it('credits a run 30 cents sharp or flat', () => {
    for (const cents of [30, -30]) expect(cleanOf(grade(AM_PENT, notes(AM_PENT), 0.5, cents).pass)).toBe(12);
  });

  it('marks a skipped note and carries on without a restart', () => {
    const run = notes(AM_PENT);
    const { pass, kinds } = grade(AM_PENT, [...run.slice(0, 4), ...run.slice(5)]);
    expect(kinds).toContain('skip');
    expect(pass.marks[4]).toBe('skip');
    expect(pass.at).toBe(12);
    expect(cleanOf(pass)).toBe(11);
  });

  it('waits on a wrong note, then counts the right one as played but not clean', () => {
    const run = notes(AM_PENT);
    const { pass, kinds } = grade(AM_PENT, [...run.slice(0, 4), (run[4] as number) - 1, ...run.slice(4)]);
    expect(kinds.filter((k) => k === 'wrong')).toHaveLength(1);
    expect(pass.marks[4]).toBe('late');
    expect(pass.at).toBe(12);
    expect(cleanOf(pass)).toBe(11);
  });

  it('lets a double pick of the note just played pass without a wrong mark', () => {
    const run = notes(AM_PENT);
    const { pass, kinds } = grade(AM_PENT, [...run.slice(0, 3), run[2] as number, ...run.slice(3)]);
    expect(kinds).not.toContain('wrong');
    expect(cleanOf(pass)).toBe(12);
  });

  it('lets the top note of a finished Up pass ring on into the next pass without a wrong mark', () => {
    const { seq } = scaleSequence(AM_PENT);
    let pass = freshPass(seq.length);
    seq.forEach((x, i) => (pass = hear(seq, pass, x.midi, i).pass));
    const next = nextPass(seq, pass);
    const top = (seq[seq.length - 1] as { midi: number }).midi;
    expect(hear(seq, next, top, seq.length).kind).toBe('ok');
    // With no pass before it, that top note is a stray, not a ring.
    expect(hear(seq, freshPass(seq.length), top, 0).kind).toBe('wrong');
  });

  it('credits the shared root once when up and down is looped', () => {
    const cfg = { ...AM_PENT, down: true };
    const { seq } = scaleSequence(cfg);
    let pass = freshPass(seq.length);
    seq.forEach((x, i) => (pass = hear(seq, pass, x.midi, i).pass));
    const next = nextPass(seq, pass);
    expect(next.at).toBe(1);
    expect(hear(seq, next, (seq[1] as { midi: number }).midi, seq.length).kind).toBe('ok');
    expect(nextPass(scaleSequence(AM_PENT).seq, pass).at).toBe(0);
  });

  // As far as every note is named: from about 150 bpm in sixteenths (100 ms a note) some go missing.
  for (const [bpm, per] of [[60, 2], [60, 4], [90, 4], [120, 2], [120, 4], [140, 4]] as const) {
    it(`hears a run in ${per === 2 ? 'eighths' : 'sixteenths'} at ${bpm} bpm, evenly`, () => {
      const sec = 60 / bpm / per;
      const cfg = { ...AM_PENT, down: true };
      const { seq, pass } = grade(cfg, notes(cfg), sec);
      expect(cleanOf(pass)).toBe(seq.length);
      expect(evenness(gapsOf(pass))).toBeGreaterThanOrEqual(90);
    });
  }

  it('scores uneven timing lower', () => {
    expect(evenness([0.5, 0.5, 0.5, 0.5])).toBe(100);
    expect(evenness([0.3, 0.7, 0.3, 0.7])).toBeLessThan(70);
    expect(evenness([0.5])).toBeNull();
  });
});
