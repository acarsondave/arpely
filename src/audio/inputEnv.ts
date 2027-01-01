import type { ClickTone } from './click';
import type { Drum } from './drums';
import type { Microphone } from './headset';
import type { Permission } from './inputState';

/** One running audio graph: the AudioContext plus the capture worklet feeding `onBlock`. */
export interface AudioGraph {
  readonly sampleRate: number;
  readonly running: boolean;
  /** The OS holds the audio for now (iOS 'interrupted': Siri, a call). A resume can't work until it lets go, and the context's own state change says when. */
  readonly held: boolean;
  resume(): Promise<void>;
  /** Calls `listener` when the context stops running while the page is in front: the OS took the audio (an alarm, a call, another app). */
  onStopped(listener: () => void): () => void;
  /** Wires the stream into the capture worklet. `at` is the context time of a block's first sample. */
  connect(stream: MediaStream, onBlock: (block: Float32Array, at: number) => void): Promise<void>;
  /** Feeds a fresh stream into the connected worklet, in place of the one connect() wired. */
  swap(stream: MediaStream): void;
  /** The context clock, in seconds: what `at` and `click` are measured on. */
  now(): number;
  /** Plays the metronome click at context time `at` (the timing drills' click unless `tone` says otherwise); the returned function cancels it if it hasn't played. */
  click(at: number, accent: boolean, tone?: ClickTone): () => void;
  /** Plays one stroke of the drums at context time `at`; cancelled as a click is. */
  drum(at: number, drum: Drum): () => void;
  /** Output plus input latency as the browser reports it, in seconds; null when it reports no output latency. */
  latency(): number | null;
  close(): Promise<void>;
}

/** The microphones there are to choose from. */
export interface Devices {
  /** Named only once one was allowed. Empty where moving to another would ask the player again. */
  list(): Promise<Microphone[]>;
  /** One was connected or disconnected, or the default changed. */
  onChange(listener: () => void): () => void;
  /** A phone or tablet, whose own microphone goes by the device's name. */
  readonly handheld: boolean;
}

/** The browser surface AudioInput needs (browser.ts has the real one). */
export interface AudioEnv {
  readonly supported: boolean;
  permission(): Promise<Permission>;
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
  /** Called synchronously inside the user gesture, when there is one: Safari only lets a context start from one. */
  createGraph(): AudioGraph;
  /** Whether the user tapped or pressed a key in the last few seconds, so audio may start. */
  gesture(): boolean;
  /** The page came back to the front: shown again, refocused (Siri and Control Center never hide it), or restored from the back/forward cache. */
  onVisible(listener: () => void): () => void;
  /** Whether the page is in front now. */
  visible(): boolean;
  readonly devices: Devices;
  /** Waits `ms`; injectable so tests don't run on wall time. */
  wait(ms: number): Promise<void>;
}
