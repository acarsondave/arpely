import type { InputAnalysis } from './analysis';
import type { AudioGraph } from './inputEnv';
import type { SilenceCheck } from './silence';

/** Everything one start() opened. Released as a unit, so a stale start can only close its own. */
export interface Session {
  readonly generation: number;
  readonly graph: AudioGraph;
  /** The microphone the player chose, if any. */
  readonly picked: string | undefined;
  /** The mic left for the one in use. */
  insteadOf: string | undefined;
  /** Arpely chose this mic, so when it goes the browser's choice takes over. */
  ours: boolean;
  /** Requests for a better mic, refused ones too. */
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
  ours: false,
  moves: 0,
  check: null,
  look: false,
  stream: null,
  analysis: null,
  unwatch: null,
  reacquiring: false,
  retrying: false,
});
