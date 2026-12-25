import type { HeardPitch as Reading } from './pitch';

/** Small seeded generator (mulberry32), so a "noisy" pluck is the same pluck on every run. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * One plucked string as the pitch tracker reports it, frame by frame (50 ms): a crowded pick attack,
 * an octave-wrong frame, a jumpy settle, a sustain that wanders a few cents with dropped frames and one
 * stray frame near the next string, then a decay into silence. Modelled on what the ear-engine tracker
 * does with a real pluck; the tests and the tuner fixture both play it.
 */
export function noisyPluck(midi: number, cents: number, seed: number, t0 = 0): Reading[] {
  const rand = rng(seed);
  const jitter = (spread: number) => (rand() * 2 - 1) * spread;
  const at = (i: number) => t0 + i * 0.05;
  const pitch = (c: number) => ({ midiFloat: midi + c / 100, crowded: false });
  const out: Reading[] = [{ midiFloat: null, crowded: true, t: at(0) }, { midiFloat: midi + 12 + jitter(0.2), crowded: false, t: at(1) }];
  for (let i = 2; i < 40; i++) {
    const decay = i >= 34;
    if (i === 20) out.push({ midiFloat: midi + 4.6, crowded: false, t: at(i) });
    else if (rand() < 0.1) out.push({ midiFloat: null, crowded: false, t: at(i) });
    else out.push({ ...pitch(cents + jitter(i < 4 ? 40 : decay ? 15 : 8)), t: at(i) });
  }
  for (let i = 40; i < 46; i++) out.push({ midiFloat: null, crowded: false, t: at(i) });
  return out;
}
