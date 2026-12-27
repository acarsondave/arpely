/* A short sound with its length known: ear questions, chords and strum patterns, on the guitar in hand. Output only: it never touches the mic. */
import { guitarKind } from '../app/guitar';
import { LEAD_SEC as FILE_LEAD_SEC, openFile, playsFiles, render } from './files';
import { loadGuitar, startGuitar, warmGuitar, type Guitar } from './guitar';

/** Stopping fades the notes out over this, rather than cutting them: a cut mid-wave clicks. */
const STOP_FADE_SEC = 0.06;
/** Time to line the first notes up before they're due. */
const LEAD_SEC = 0.02;
/** What a release leaves ringing after `sec`. */
const REST_SEC = 0.2;

/**
 * Plays the `sec` seconds `draw` puts on the guitar from `t0`. Resolves once it sounds, with a `stop` that fades out what
 * is still to ring; rejects with a SoundProblem, so the caller can say it can't play.
 */
export async function playPhrase(sec: number, level: number, draw: (guitar: Guitar, out: AudioNode, t0: number) => void): Promise<{ stop: () => void }> {
  const to = (c: BaseAudioContext) => {
    const out = new GainNode(c, { gain: level });
    out.connect(c.destination);
    return out;
  };
  if (playsFiles()) {
    const kind = await guitarKind.ready();
    // Loaded before the render, whose own failure would say nothing about the connection.
    await loadGuitar(new OfflineAudioContext(1, 1, 48_000), kind);
    const sound = await openFile(await render(FILE_LEAD_SEC + sec + REST_SEC, async (c) => draw(await loadGuitar(c, kind), to(c), FILE_LEAD_SEC)));
    await sound.start();
    return { stop: () => sound.stop(STOP_FADE_SEC) };
  }
  const { c, guitar } = await startGuitar(guitarKind.ready());
  const out = to(c);
  draw(guitar, out, c.currentTime + LEAD_SEC);
  const done = setTimeout(() => out.disconnect(), (LEAD_SEC + sec + REST_SEC) * 1000);
  return {
    stop() {
      clearTimeout(done);
      out.gain.cancelScheduledValues(c.currentTime);
      out.gain.setTargetAtTime(0, c.currentTime, STOP_FADE_SEC / 3);
      setTimeout(() => out.disconnect(), STOP_FADE_SEC * 1000 + 50);
    },
  };
}

/**
 * Loads the guitar before the first question, so the drill's timers and the notes start together. A failure
 * is left for playPhrase to report: it tries again and says so.
 */
export const warmNotes = () => warmGuitar(guitarKind.ready());
