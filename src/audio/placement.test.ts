import { describe, expect, it } from 'vitest';
import { ChordCounter } from './changes';
import { ChordHearer, type Heard } from './chordHearer';
import { clickWave } from './click';
import { MIN_PLACEMENT_SEC, MIN_RISE } from './placement';
import { plucked } from './pluckTone.fixture';
import { RATE, strum } from './strumTone.fixture';

const BLOCK = 1024;
const CANDIDATES = ['E', 'A', 'D', 'G', 'C', 'Em', 'Am', 'Dm'];
const strike = (at: number, chord: string): Heard => ({ at, chord, source: 'strike' });
const play = (c: ChordCounter, heard: Heard[]) => heard.map((h) => c.hear(h));

describe('placements in a clean drill', () => {
  it('counts one placement once: not a swell in its ring, nor a second strike too soon to be a new one', () => {
    const c = new ChordCounter(['G'], 'clean');
    const swell = { ...strike(2, 'G'), rise: MIN_RISE - 0.01 };
    expect(play(c, [{ ...strike(1, 'G'), rise: 3 }, strike(1 + MIN_PLACEMENT_SEC - 0.01, 'G'), swell, { ...swell, chord: 'Em' }, { ...strike(2.5, 'G'), rise: MIN_RISE }])).toEqual(['clean', 'repeat', 'ignored', 'ignored', 'clean']);
    expect(c.count).toBe(2);
    // A new mic rate restarts the clock at 0: the next placement is not "too soon" after the old one.
    c.newClock();
    expect(c.hear(strike(0.4, 'G'))).toBe('clean');
  });

  it('a change is never held back by the placement rules', () => {
    const c = new ChordCounter(['G', 'C']);
    expect(play(c, [strike(1, 'G'), { ...strike(1.4, 'C'), rise: 1 }, strike(1.8, 'G')])).toEqual(['opened', 'changed', 'changed']);
  });

  it('counts a new shape straight away: the floor is per shape', () => {
    const c = new ChordCounter(['G', 'D'], 'clean');
    c.hear(strike(1, 'G'));
    c.ask(1);
    expect(c.hear(strike(1.3, 'D'))).toBe('clean');
  });

  it('holds the floor when the next target is the same shape', () => {
    const c = new ChordCounter(['G', 'G'], 'clean');
    c.hear(strike(1, 'G'));
    c.ask(1);
    expect(c.hear(strike(1.3, 'G'))).toBe('repeat');
  });

  it('takes three quick close strikes as one placement in a clean drill, and as three tries in changes', () => {
    const close = (at: number): Heard => ({ at, chord: null, source: 'strike', near: { chord: 'Dm', suspects: [{ string: 1, midi: 45, kind: 'extra', confidence: 1 }], toneOnly: true } });
    expect(play(new ChordCounter(['Dm'], 'clean'), [strike(1, 'Dm'), close(1.2), close(1.35), close(1.5), close(1.9), close(2.05), close(2.6), close(3.3)])).toEqual(['clean', 'almost', 'almost', 'almost', 'almost', 'almost', 'almost', 'clean']);
    expect(play(new ChordCounter(['G', 'Dm']), [strike(1, 'G'), close(1.2), close(1.35), close(1.5)])).toEqual(['opened', 'almost', 'almost', 'changed']);
  });

  // The second is a soft strum over a loud ring, measured at a rise of 1.132: MIN_RISE can't go much higher.
  it.each([[1, 1.2], [0.3, 0.7]])('counts a strum played again over its own ring, at %s of its loudness after %s s', (loud, gap) => {
    const one = strum('G', 3);
    const again = Math.round(gap * RATE);
    const audio = new Float32Array(one.length + again);
    one.forEach((x, i) => {
      audio[i] = (audio[i] ?? 0) + x;
      audio[i + again] = (audio[i + again] ?? 0) + loud * x;
    });
    const h = new ChordHearer(CANDIDATES);
    const c = new ChordCounter(['G'], 'clean');
    for (let i = 0; i < audio.length; i += BLOCK) play(c, h.hear(audio.subarray(i, i + BLOCK), RATE));
    expect(c.count).toBe(2);
  });

  it.each([0.02, 0.06, 0.1, 0.18])('a metronome click %s s before a strum does not hide it', (lead) => {
    const one = strum('G', 1.9); // the strum starts 0.5 s in
    const audio = new Float32Array(one.length * 3);
    const click = clickWave(RATE, true, 'chord');
    for (let k = 0; k < 3; k++) {
      audio.set(one, k * one.length);
      const at = k * one.length + Math.round((0.5 - lead) * RATE);
      click.forEach((x, i) => (audio[at + i] = (audio[at + i] ?? 0) + x));
    }
    const h = new ChordHearer(CANDIDATES);
    const c = new ChordCounter(['G'], 'clean');
    for (let i = 0; i < audio.length; i += BLOCK) play(c, h.hear(audio.subarray(i, i + BLOCK), RATE));
    expect(c.count).toBe(3);
  });

  // The listener also strikes on swells in a ring. Those carry no attack, so a clean drill can tell them from a strum.
  it('measures a big rise at a strum and next to none at a swell in its ring', () => {
    const h = new ChordHearer(CANDIDATES);
    const audio = plucked([0, 2, 2, 1, 0, 0], 4, {}, 2.4);
    const heard: Heard[] = [];
    for (let i = 0; i < audio.length; i += BLOCK) heard.push(...h.hear(audio.subarray(i, i + BLOCK), RATE));
    const strikes = heard.filter((x) => x.source === 'strike');
    const strums = strikes.filter((x) => (x.rise ?? Infinity) > 2);
    const swells = strikes.filter((x) => (x.rise ?? Infinity) < MIN_RISE);
    expect(strums).toHaveLength(4);
    expect(swells.length).toBeGreaterThan(0);
    expect(strums.length + swells.length).toBe(strikes.length);
    const c = new ChordCounter(['E'], 'clean');
    heard.forEach((x) => c.hear(x));
    expect(c.count).toBe(4);
  });
});
