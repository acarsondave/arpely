import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ChordHearer } from './chordHearer';
import { withClicks } from './click.fixture';

/*
 * metronome.leak.test.ts with a real guitar under the clicks: synthetic strums are clean harmonic tones,
 * and a real strum's pick noise and body resonance spread into bands they leave empty. GuitarSet (CC BY
 * 4.0) singer-songwriter comping, mic'd, 6 s of E then 6 s of A (fixtures/README.md).
 */
const BLOCK = 1024;
const BPM = 68;

function wav(name: string) {
  const bytes = new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // ffmpeg writes a LIST chunk before data, so find it rather than assume the 44-byte header.
  let at = 12;
  while (String.fromCharCode(...bytes.subarray(at, at + 4)) !== 'data') at += 8 + view.getUint32(at + 4, true);
  const out = new Float32Array(view.getUint32(at + 4, true) / 2);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(at + 8 + 2 * i, true) / 32768;
  // The reader handles 16-bit mono PCM only; a re-encoded fixture should fail here, not miscount.
  if (view.getUint16(20, true) !== 1 || view.getUint16(22, true) !== 1 || view.getUint16(34, true) !== 16) throw new Error(`${name}: not 16-bit mono PCM`);
  return { rate: view.getUint32(24, true), audio: out };
}

/** Strikes accepted as `chord`, before a clean drill's placement rules (placement.ts) could hide one the click added. */
function count(audio: Float32Array, rate: number, chord: string) {
  const hearer = new ChordHearer([chord, ...['E', 'A', 'D', 'G', 'C', 'Em', 'Am'].filter((c) => c !== chord)]);
  let n = 0;
  for (let i = 0; i < audio.length; i += BLOCK) for (const h of hearer.hear(audio.subarray(i, i + BLOCK), rate)) if (h.source === 'strike' && h.chord === chord) n++;
  return n;
}

describe('metronome click under a real recording', () => {
  // The dry counts are pinned so a hearer that stops hearing the take can't pass by counting zero twice.
  it.each([
    ['guitarset-ss1-e.wav', 'E', 9],
    ['guitarset-ss1-a.wav', 'A', 3],
  ])('%s: the chord click never changes the count', (file, chord, dry) => {
    const { rate, audio } = wav(file);
    expect(count(audio, rate, chord)).toBe(dry);
    for (const level of [0.25, 0.5, 1]) expect(count(withClicks(audio, rate, BPM, level, 'chord'), rate, chord)).toBe(dry);
  }, 30_000);
});
