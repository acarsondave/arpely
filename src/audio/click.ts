/** Which click: `strum` is the one the timing drills listen for (ClickEar); `chord` is for drills that name chords. */
export type ClickTone = 'strum' | 'chord';

/** A click's partials in Hz, its length and decay in seconds, its attack ramp, and its gain off and on the accent. */
interface Shape {
  partials: number[];
  sec: number;
  decay: number;
  /** 0 to 1 over the attack. A hard edge is broadband and would reach the guitar's own band, where strums are heard. */
  attack: (t: number) => number;
  gain: number;
  accent: number;
}

/**
 * `strum` sits above where a strummed guitar puts its energy, where the ear is keenest. The chord hearer
 * takes that click for a strike and counts it (a D held for three strums counted 9 with clicks at a tenth
 * of the strum's peak), so `chord` sits above the band the hearer keeps after decimating to 11 or 12 kHz,
 * where it adds no strike and loses no strum (metronome.leak.test.ts). A 48 kHz mic lets more of 6 kHz
 * through than a 44.1 kHz one, hence 7.2 kHz.
 *
 * The ear is over 10 dB less keen up there (ISO 226), so `chord` rings longer, on one partial with all the headroom
 * (two short ones sounded lighter than `strum`, and would beat in the guitar's band on a small speaker). A speaker
 * that distorts can still turn the click's envelope into low energy (2% simulated at 44.1 kHz changed 2 of 168 counts).
 */
export const CLICKS: Record<ClickTone, Shape> = {
  strum: { partials: [2600, 3900], sec: 0.03, decay: 0.006, attack: (t) => Math.min(1, t / 0.001), gain: 0.55, accent: 0.9 },
  chord: { partials: [7200], sec: 0.1, decay: 0.02, attack: (t) => (t < 0.002 ? 0.5 - 0.5 * Math.cos((Math.PI * t) / 0.002) : 1), gain: 0.7, accent: 1.08 },
};

/**
 * The metronome click, as samples. It is fixed, so the mic can look for exactly this shape (ClickEar)
 * instead of for anything loud near the beat. The first beat of a bar is louder, same shape.
 */
export function clickWave(sampleRate: number, accent = false, tone: ClickTone = 'strum'): Float32Array<ArrayBuffer> {
  const shape = CLICKS[tone];
  const n = Math.round(shape.sec * sampleRate);
  const out = new Float32Array(n);
  const gain = accent ? shape.accent : shape.gain;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const env = shape.attack(t) * Math.exp(-t / shape.decay);
    let v = 0;
    for (const f of shape.partials) v += Math.sin(2 * Math.PI * f * t);
    out[i] = (gain * env * v) / shape.partials.length;
  }
  return out;
}
