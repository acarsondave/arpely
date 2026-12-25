import type { InputAnalysis } from './analysis';
import type { AudioGraph } from './inputEnv';
import type { SilenceCheck } from './silence';

/** Everything one start() opened. Released as a unit, so a stale start can only close its own. */
export interface Session {
  readonly generation: number;
  readonly graph: AudioGraph;
  /** The microphone the player chose, if any. */
  readonly picked: string | undefined;
  /** The wireless headset left for the device's own mic. */
  insteadOf: string | undefined;
  /** Requests for the device's own mic, refused ones too. */
  moves: number;
  /** Runs until a mic Arpely chose has given a sound; null once it has, and for every other mic. */
  check: SilenceCheck | null;
  /** The microphones changed while a request was in flight: look again after it. */
  look: boolean;
  stream: MediaStream | null;
  analysis: InputAnalysis | null;
  /** Stops listening for the tab coming back, the context stopping and microphones coming and going. */
  unwatch: (() => void) | null;
  /** A fresh mic request is in flight, so a second trigger (mute, then the return) doesn't open two. */
  reacquiring: boolean;
  /** Between two tries of that request, waiting out the pause; the chain keeps its count. */
  retrying: boolean;
}

export const newSession = (generation: number, graph: AudioGraph, picked: string | undefined): Session => ({
  generation,
  graph,
  picked,
  insteadOf: undefined,
  moves: 0,
  check: null,
  look: false,
  stream: null,
  analysis: null,
  unwatch: null,
  reacquiring: false,
  retrying: false,
});

export type MicInfo = { sampleRate: number; device: string; insteadOf?: string; settings: Record<string, unknown> };

export function describeMic(track: MediaStreamTrack, sampleRate: number, insteadOf: string | undefined): MicInfo {
  const s: MediaTrackSettings & { latency?: number } = track.getSettings?.() ?? {};
  const { echoCancellation, noiseSuppression, autoGainControl, channelCount, latency } = s;
  return { sampleRate, device: track.label || 'Microphone', insteadOf, settings: { echoCancellation, noiseSuppression, autoGainControl, sampleRate: s.sampleRate, channelCount, latency } };
}
