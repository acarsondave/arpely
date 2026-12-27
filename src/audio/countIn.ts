import { clickWave } from './click';
import { openFile, playsFiles, render } from './files';
import { startSpeaker } from './speaker';

/*
 * Count-in clicks for checking a tapped downbeat: the clicks land on the beats before it and on it,
 * so a tap that is early or late is heard against the record. Its own context, or a file; it
 * never opens the mic.
 */

let ctx: AudioContext | null = null;
/** A loaded element takes about this long from play() to its first sound. */
const START_SEC = 0.007;

/** Puts the clicks on `c`, the last one at `end`, leaving out those already past. */
function clicks(c: BaseAudioContext, beats: number, beatSec: number, end: number): AudioBufferSourceNode[] {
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
    const at = end - k * beatSec;
    if (at < c.currentTime) continue;
    const src = c.createBufferSource();
    src.buffer = k === 0 || k === beats ? accent : plain;
    src.connect(c.destination);
    src.start(at);
    sources.push(src);
  }
  return sources;
}

/**
 * Plays `beats` clicks spaced `beatSec` apart, the last (accented) one `inSec` from now.
 * Returns a stop function. Rejects when the browser won't start audio (no user gesture, no device).
 */
export async function countIn(beats: number, beatSec: number, inSec: number): Promise<() => void> {
  if (playsFiles()) {
    const asked = performance.now();
    const sound = await openFile(await render(inSec + 0.1, (c) => clicks(c, beats, beatSec, inSec)));
    // Joined where it has got to since, so drawing it doesn't make the clicks late.
    await sound.start((performance.now() - asked) / 1000 + START_SEC);
    return () => sound.stop();
  }
  const c = (ctx ??= new AudioContext());
  await startSpeaker(c);
  const sources = clicks(c, beats, beatSec, c.currentTime + inSec);
  return () => sources.forEach((s) => s.stop());
}
