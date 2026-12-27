/* What the coach speaks through: an AudioContext, or for Safari on a Mac a deck that plays each line as a file (files.ts). */
import { FADE_SEC } from './coachTiming';
import { openFile, render, unlockFiles, type FileSound } from './files';
import type { SoundProblem } from './speaker';

/** What coach.ts reads and asks of either. */
export type Deck = AudioContext | FileDeck;
type Clip = { buffer: AudioBuffer; /** On the deck's clock. */ at: number };

/** A loaded element takes about this long from play() to its first sound. */
const START_SEC = 0.007;

export class FileDeck extends EventTarget {
  state: 'suspended' | 'running' = 'suspended';
  outputLatency = 0;
  onstatechange: (() => void) | null = null;
  get currentTime() {
    return performance.now() / 1000;
  }
  /** Runs from the first press on: a file needs no context kept awake. */
  async resume() {
    if (this.state === 'running' || !unlockFiles()) return;
    this.state = 'running';
    this.onstatechange?.();
    this.dispatchEvent(new Event('statechange'));
  }
  async suspend() {}
  decodeAudioData(data: ArrayBuffer) {
    return new OfflineAudioContext(1, 1, 48_000).decodeAudioData(data);
  }
}

function schedule(c: BaseAudioContext, clips: readonly Clip[], from: number, ended?: () => void) {
  const gain = c.createGain();
  gain.connect(c.destination);
  const sources = clips.map(({ buffer, at }) => {
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);
    if (ended) src.onended = ended;
    src.start(Math.max(0, at - from));
    return src;
  });
  return { gain, sources };
}

/** Plays the clips at their times. `ended` hears of the end of a clip played alone. Returns a stop with a short fade. */
export function playClips(c: Deck, clips: readonly Clip[], ended?: (problem?: SoundProblem) => void): () => void {
  if (!(c instanceof FileDeck)) {
    const { gain, sources } = schedule(c, clips, 0, ended && (() => ended()));
    return () => {
      gain.gain.setTargetAtTime(0, c.currentTime, FADE_SEC / 3);
      for (const s of sources) s.stop(c.currentTime + FADE_SEC);
    };
  }
  const from = c.currentTime;
  const sec = Math.max(...clips.map((x) => x.at - from + x.buffer.duration));
  let sound: FileSound | undefined;
  let over = false;
  const end = (problem?: SoundProblem) => {
    if (over) return;
    over = true;
    ended?.(problem);
  };
  const play = async () => {
    sound = await openFile(await render(sec, (o) => schedule(o, clips, from)), end);
    if (over) return sound.stop();
    // Joined where the silence before the first line has got to, so drawing it doesn't make the line late.
    const lead = Math.min(...clips.map((x) => x.at)) - from;
    await sound.start(Math.min(lead, c.currentTime - from + START_SEC));
  };
  play().catch((err: SoundProblem) => {
    console.warn('Coach voice: the line did not play.', err);
    end(err);
  });
  return () => {
    sound?.stop(FADE_SEC);
    end();
  };
}
