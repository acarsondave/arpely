import { clickWave } from './click';
import { startSpeaker } from './speaker';

/*
 * Count-in clicks for checking a tapped downbeat: the clicks land on the beats before it and on it,
 * so a tap that is early or late is heard against the record. Its own short-lived context; it
 * never opens the mic.
 */

let ctx: AudioContext | null = null;

/**
 * Plays `beats` clicks spaced `beatSec` apart, the last (accented) one `inSec` from now.
 * Returns a stop function. Rejects when the browser won't start audio (no user gesture, no device).
 */
export async function countIn(beats: number, beatSec: number, inSec: number): Promise<() => void> {
  const c = (ctx ??= new AudioContext());
  await startSpeaker(c);
  const buffer = (accented: boolean) => {
    const wave = clickWave(c.sampleRate, accented);
    const b = c.createBuffer(1, wave.length, c.sampleRate);
    b.copyToChannel(wave, 0);
    return b;
  };
  const plain = buffer(false);
  const accent = buffer(true);
  const sources: AudioBufferSourceNode[] = [];
  for (let k = beats; k >= 0; k--) {
    const at = c.currentTime + inSec - k * beatSec;
    if (at < c.currentTime) continue;
    const src = c.createBufferSource();
    src.buffer = k === 0 || k === beats ? accent : plain;
    src.connect(c.destination);
    src.start(at);
    sources.push(src);
  }
  return () => sources.forEach((s) => s.stop());
}
