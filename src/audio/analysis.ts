import { PitchTracker, StringTracker, TRACKER_PRESETS, type PitchFrame } from 'ear-engine';
import { Feed } from './feed';

/** Level floor: -60 dBFS reads as an empty meter, 0 dBFS as full. A guitar at playing distance sits around -30 to -12. */
export const FLOOR_DB = -60;

/** RMS of a block mapped to 0-1 on a dB scale, so quiet playing still moves the meter. */
export function levelOf(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const s of samples) sum += s * s;
  const rms = Math.sqrt(sum / samples.length);
  if (rms === 0) return 0;
  const db = 20 * Math.log10(rms);
  return Math.min(1, Math.max(0, (db - FLOOR_DB) / -FLOOR_DB));
}

/** `frame.time` is on the context clock, like a block's `at`. */
export type PitchListener = (frame: Readonly<PitchFrame>) => void;

/** Adds a listener until the function it returns is called. */
export const listen = <T>(listeners: Set<T>, listener: T) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Raw input blocks for ear-engine analyses that need the waveform (strum and chord checks); `at` is the block's start on the context clock. */
export type BlockListener = (block: Float32Array, sampleRate: number, at: number) => void;

/**
 * Main-thread analysis of one session's input blocks: the level for the meter and, while anyone
 * listens, ear-engine's pitch frames. All pitch logic lives in ear-engine; this only feeds it.
 */
export class InputAnalysis {
  level = 0;
  private readonly pitch: Feed;
  private readonly string: Feed;
  private readonly blockListeners: ReadonlySet<BlockListener>;
  private readonly sampleRate: number;

  constructor(sampleRate: number, pitchListeners: ReadonlySet<PitchListener>, blockListeners: ReadonlySet<BlockListener> = new Set(), stringListeners: ReadonlySet<PitchListener> = new Set()) {
    this.pitch = new Feed(new PitchTracker({ ...TRACKER_PRESETS.guitar, sampleRate }), pitchListeners, sampleRate);
    this.string = new Feed(new StringTracker({ sampleRate }), stringListeners, sampleRate);
    this.blockListeners = blockListeners;
    this.sampleRate = sampleRate;
  }

  push(block: Float32Array, at: number) {
    this.level = levelOf(block);
    this.blockListeners.forEach((l) => l(block, this.sampleRate, at));
    this.pitch.push(block, at);
    this.string.push(block, at);
  }
}
