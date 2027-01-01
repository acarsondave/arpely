/* A plain drum beat as samples, for a riff played in headphones with the microphone on. */

export type Drum = 'kick' | 'snare' | 'hat';

/**
 * Drawn and not recorded, so that what leaks out of headphones holds no pitch the note listener could take for the
 * guitar's: the kick falls through its notes in a few hundredths of a second and rests under the low E, and the rest is
 * noise. From a speaker as loud as the guitar they still hide notes played just before a stroke, about one in a hundred
 * against one in a thousand for the click, and no shape tried was as harmless as the click. So they wait for headphones
 * (keptPulse.ts). `sec` long; `peak` is how loud it gets, 1 the most a speaker takes, with room for a hat over either.
 */
const SHAPE: Record<Drum, { sec: number; peak: number; at: (t: number, hiss: number) => number }> = {
  kick: { sec: 0.18, peak: 0.7, at: (t, hiss) => Math.sin(2 * Math.PI * (48 * t + 3.6 * (1 - Math.exp(-t / 0.022)))) * Math.exp(-t / 0.045) + 0.12 * hiss * Math.exp(-t / 0.004) },
  snare: { sec: 0.12, peak: 0.45, at: (t, hiss) => hiss * Math.exp(-t / 0.025) + 0.3 * Math.sin(2 * Math.PI * (120 * t + 1.2 * (1 - Math.exp(-t / 0.016)))) * Math.exp(-t / 0.018) },
  hat: { sec: 0.07, peak: 0.2, at: (t, hiss) => hiss * Math.exp(-t / 0.016) },
};

/** One stroke. The same every time: the noise starts from a fixed seed. */
export function drumWave(sampleRate: number, drum: Drum): Float32Array<ArrayBuffer> {
  const { sec, peak, at } = SHAPE[drum];
  const out = new Float32Array(Math.round(sec * sampleRate));
  let seed = 1;
  let [x1, x2] = [0, 0];
  let top = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    seed = (seed * 48271) % 2147483647;
    const x = (seed / 2147483647) * 2 - 1;
    // White noise less its own neighbours: what is left is the hiss, above the guitar.
    const hiss = (x - 2 * x1 + x2) / 4;
    [x1, x2] = [x, x1];
    // Eased in over a millisecond and out at the end, so no edge clicks.
    out[i] = at(t, hiss) * Math.min(1, t / 0.001, (sec - t) / 0.01);
    top = Math.max(top, Math.abs(out[i] ?? 0));
  }
  return out.map((v) => (v * peak) / top);
}

/**
 * What the drums play on beat `beat` of a bar of `beats`, each stroke with how far into the beat it falls: the kick on
 * one, snare and kick in turn after it, a last odd beat on the snare. The hat keeps the eighths, or the thirds of a beat cut in three.
 */
export function drumBeat(beat: number, beats: number, slots: number): { drum: Drum; part: number }[] {
  const parts = slots % 3 === 0 ? 3 : 2;
  const back = beat % 2 === 1 || (beat > 0 && beat === beats - 1);
  return [{ drum: back ? 'snare' : 'kick', part: 0 }, ...Array.from({ length: parts }, (_, i) => ({ drum: 'hat' as const, part: i / parts }))];
}
