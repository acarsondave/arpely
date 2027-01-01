import { FLOOR_DB } from './analysis';
import type { AudioEnv } from './input';

/**
 * A steady input for fixture mode: the named device, holding one level. `permission` is the browser's
 * answer: granted (the default), still asking (the prompt never closes), or blocked.
 */
export type InputScript = {
  device: string;
  level: number;
  permission?: 'granted' | 'prompt' | 'denied';
  /** Struck strums a chord drill hears in order once it starts listening, as the engine would name them (null: none of its chords). */
  strums?: (string | null)[];
  /** Milliseconds between scripted strums. */
  strumEvery?: number;
  /** A timing drill's take: each strum's offset from its click in ms, and whether the drill still waits for its click. */
  timing?: { hits: number[]; click: 'heard' | 'waiting' };
  /** A pattern drill's take, slot by slot from the first click: the strum's offset in ms, or null for none heard. */
  pattern?: { slots: (number | null)[]; click: 'heard' | 'waiting' };
  /** What the tuner hears once it starts listening: fractional MIDI pitches, null for silence, or several strings at once. */
  pitch?: { midiFloat: number | null; crowded: boolean; t: number }[];
  /** Play `pitch` in real time, each reading at its `t`, instead of all at once. */
  pitchPaced?: boolean;
};

/**
 * An AudioEnv with no browser audio behind it: permission is the script's, the stream's one track carries
 * `device` as its label, and the graph delivers a single block whose levelOf() is `level`. Nothing
 * else arrives, so the meter holds still and no pitch or chord is ever heard.
 */
export function scriptedEnv({ device, level, permission = 'granted' }: InputScript): AudioEnv {
  const track = Object.assign(new EventTarget(), { label: device, stop() {} });
  const stream = { getAudioTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream;
  // A constant block's RMS is its value, so this is levelOf's dB mapping run backwards.
  const block = new Float32Array(128).fill(10 ** ((FLOOR_DB * (1 - level)) / 20));
  let running = false;
  return {
    supported: true,
    permission: async () => permission,
    getUserMedia: () => {
      if (permission === 'denied') return Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
      // A prompt nobody answers: the request stays open.
      if (permission === 'prompt') return new Promise<MediaStream>(() => {});
      return Promise.resolve(stream);
    },
    createGraph: () => ({
      sampleRate: 48000,
      held: false,
      get running() {
        return running;
      },
      resume: async () => {
        running = true;
      },
      onStopped: () => () => {},
      connect: async (_stream, onBlock) => onBlock(block, 0),
      swap: () => {},
      now: () => performance.now() / 1000,
      click: () => () => {},
      drum: () => () => {},
      latency: () => null,
      close: async () => void (running = false),
    }),
    devices: { list: async () => [], onChange: () => () => {}, handheld: false },
    gesture: () => true,
    onVisible: () => () => {},
    visible: () => true,
    wait: (ms) => new Promise((done) => setTimeout(done, ms)),
  };
}
