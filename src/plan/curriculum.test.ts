import { describe, expect, it } from 'vitest';
import { MODULES, moduleForChords, starterPlan, taught } from './curriculum';

describe('placement from known chords', () => {
  it('places by the latest module that teaches a known chord', () => {
    expect(moduleForChords(['E', 'A', 'G', 'C'])).toBe(6);
  });

  it('treats chords no module teaches as unplaced, so setup fades them', () => {
    expect(['F', 'B7'].some(taught)).toBe(false);
    expect(moduleForChords(['F', 'B7'])).toBe(1);
    expect(['F', 'G'].some(taught)).toBe(true);
  });
});

describe('the first session', () => {
  it('ends with the song only when the module names one', () => {
    for (const m of MODULES) {
      const songs = starterPlan(m.n).filter((t) => t.drill === 'song');
      expect(songs.map((t) => [t.title, t.seconds])).toEqual(m.song ? [[m.song.title, m.song.seconds]] : []);
    }
    expect(starterPlan(7).at(-1)).toMatchObject({ title: 'Bad Moon Rising', drill: 'song', seconds: 141 });
  });
});
