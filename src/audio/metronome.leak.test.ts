import { describe, expect, it } from 'vitest';
import { ChordHearer } from './chordHearer';
import { clickWave, type ClickTone } from './click';
import { withClicks } from './click.fixture';
import { RATE, strum } from './strumTone.fixture';

/*
 * A chord drill's metronome plays through the same speaker the mic hears. Its click must never be
 * counted: three held strums with clicks under them must count what they count without (at 48 kHz a
 * repeat in a ringing chord may go missing). The timing drills' click (`strum`) fails this, which is
 * why chord drills click on the `chord` tone.
 */
const BLOCK = 1024;
const BPM = 100;

/** When each strike accepted as `chord` began, before a clean drill's placement rules (placement.ts) could hide one the click added. */
function strikes(audio: Float32Array, chord: string, rate = RATE) {
  const hearer = new ChordHearer([chord, ...['E', 'A', 'D', 'G', 'C', 'Em', 'Am'].filter((c) => c !== chord)]);
  const at: number[] = [];
  for (let i = 0; i < audio.length; i += BLOCK) for (const h of hearer.hear(audio.subarray(i, i + BLOCK), rate)) if (h.source === 'strike' && h.chord === chord) at.push(h.at);
  return at;
}

const count = (audio: Float32Array, chord: string) => strikes(audio, chord).length;

function held(chord: string, rate = RATE) {
  const one = strum(chord, 1.6, rate);
  const out = new Float32Array(one.length * 3);
  for (let k = 0; k < 3; k++) out.set(one, k * one.length);
  return out;
}

describe('metronome click and the chord hearer', () => {
  it.each(['D', 'Am', 'C', 'G', 'Em'])('the chord click never changes the count of %s', (chord) => {
    const take = held(chord);
    const dry = count(take, chord);
    for (const level of [0.25, 1]) expect(count(withClicks(take, RATE, BPM, level, 'chord'), chord)).toBe(dry);
  }, 30_000);

  // A 48 kHz mic is decimated to 12 kHz, not 11: the hearer's band reaches higher, nearer the click.
  it.each(['D', 'G', 'C'])('at 48 kHz it never adds a strike or loses a strum: %s', (chord) => {
    const take = held(chord, 48000);
    const dry = strikes(take, chord, 48000);
    const wet = strikes(withClicks(take, 48000, BPM, 1, 'chord'), chord, 48000);
    // A repeat the detector finds in a chord still ringing may go missing under a click this loud. It can come 0.15 s after
    // its strum, so a wider match than 0.05 s would take it for the strum.
    const near = (at: number, list: number[]) => list.some((t) => Math.abs(t - at) < 0.05);
    for (const k of [0, 1, 2]) expect(near(0.5 + (k * take.length) / 3 / 48000, wet)).toBe(true);
    for (const t of wet) expect(near(t, dry)).toBe(true);
    expect(dry.length - wet.length).toBeLessThanOrEqual(1);
  }, 30_000);

  // Past full scale the speaker clips, which spreads the click into the band the hearer keeps.
  it.each([22050, 44100, 48000, 96000])('no click clips at %i Hz', (rate) => {
    for (const tone of ['strum', 'chord'] as const) expect(Math.max(...clickWave(rate, true, tone).map(Math.abs))).toBeLessThan(1);
  });

  // Up there the ear is over 10 dB less keen, so the chord click has to carry far more energy to sound as loud.
  it('the chord click carries at least 6 dB more energy than the timing click', () => {
    const energy = (tone: ClickTone) => clickWave(RATE, false, tone).reduce((sum, v) => sum + v * v, 0);
    expect(10 * Math.log10(energy('chord') / energy('strum'))).toBeGreaterThan(6);
  });

  it('the timing click would be counted, so chord drills must not use it', () => {
    const take = held('D');
    expect(count(withClicks(take, RATE, BPM, 0.25, 'strum'), 'D')).toBeGreaterThan(count(take, 'D'));
  });
});
