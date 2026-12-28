/*
 * A click with no mic behind it, for a timer: nothing listens, so it plays through the speaker alone. A context runs the
 * same scheduler as the mic's clock; Safari on a Mac plays files (files.ts), each holding some bars of clicks.
 */
import { clickWave, type ClickTone } from './click';
import { coachSpeaker } from './coach';
import { beatIn } from './countedIn';
import { MAX_SEC, openFile, playsFiles, render, sleep, type FileSound } from './files';
import { openOutput } from './output';
import { claimSpeaker } from './speaker';

/** What a scheduler books clicks on: the mic's graph, or a speaker. */
export type ClickClock = {
  now: () => number;
  latency: () => number | null;
  click: (at: number, accent: boolean, tone?: ClickTone) => () => void;
};

/** A click buffer of `c`. */
function waveOn(c: BaseAudioContext, accent: boolean, tone: ClickTone) {
  const wave = clickWave(c.sampleRate, accent, tone);
  const buffer = c.createBuffer(1, wave.length, c.sampleRate);
  buffer.copyToChannel(wave, 0);
  return buffer;
}

function strike(c: BaseAudioContext, buffer: AudioBuffer, at: number) {
  const src = c.createBufferSource();
  src.buffer = buffer;
  src.connect(c.destination);
  src.start(at);
  return () => src.stop();
}

/**
 * The speaker as a clock to book clicks on. The coach's own, while it runs: in a coached session no press comes before a
 * timer starts, and an iPhone starts a new one only inside a press. Rejects with a SoundProblem.
 */
export async function speakerClock(): Promise<ClickClock> {
  const c = coachSpeaker() ?? (await openOutput());
  claimSpeaker();
  const waves = new Map<string, AudioBuffer>();
  return {
    now: () => c.currentTime,
    latency: () => c.outputLatency || 0,
    click(at, accent, tone = 'strum') {
      const key = `${tone}${accent}`;
      const wave = waves.get(key) ?? waveOn(c, accent, tone);
      waves.set(key, wave);
      return strike(c, wave, at);
    },
  };
}

export const clicksAsFiles = playsFiles;

/** Seconds a file starts ahead of its first click, silent: time to put it on its place. */
const LEAD_SEC = 0.2;
/** A loaded element takes about this long from play() to its first sound. */
const START_SEC = 0.007;
/** Each file is begun this long before it is due: drawing and loading take well under a second. */
const READY_SEC = 1.5;
const LOOK_MS = 25;

/** A file drawn before it is due. */
type Drawn = { sound: FileSound; index: number; bpm: number };
type Pace = { bpm: number; beats: number };

/**
 * Clicks as files on the page's clock, beat after beat until stopped. A new tempo carries on from the next beat, so the
 * bar keeps its place. `onBeat` is told each beat as it sounds, `onProblem` when one didn't start.
 */
export function fileClicks(pace: () => Pace, tone: ClickTone, onBeat: (beat: number) => void, onProblem: (err: unknown) => void): () => void {
  let stopped = false;
  const sounding = new Set<FileSound>();
  const now = () => performance.now() / 1000;
  const stop = () => {
    stopped = true;
    for (const s of sounding) s.stop();
  };

  /** One file: `n` beats from beat `first`, whose click is due at `at`. */
  async function open(first: number, n: number, { bpm, beats }: Pace): Promise<FileSound> {
    const beat = 60 / bpm;
    const file = await render(LEAD_SEC + n * beat, (c) => {
      const [plain, accent] = [waveOn(c, false, tone), waveOn(c, true, tone)];
      for (let k = 0; k < n; k++) strike(c, (first + k) % beats === 0 ? accent : plain, LEAD_SEC + k * beat);
    });
    return openFile(file);
  }

  async function run() {
    let index = 0;
    let due = now() + LEAD_SEC;
    let ahead: Drawn | null = null;
    while (!stopped) {
      const p = { ...pace() };
      const beat = 60 / p.bpm;
      const n = Math.max(1, Math.floor((MAX_SEC - LEAD_SEC) / beat / p.beats)) * p.beats;
      const fits = ahead?.index === index && ahead.bpm === p.bpm;
      if (ahead && !fits) ahead.sound.stop();
      const sound = ahead && fits ? ahead.sound : await open(index, n, p);
      // Drawn too late for its place, as the first always is: it joins where the beat has got to.
      if (index === 0) due = now() + (beatIn(LEAD_SEC, beat) ?? LEAD_SEC);
      if (stopped) return sound.stop();
      await sleep(Math.max(0, (due - LEAD_SEC - now()) * 1000));
      if (stopped) return sound.stop();
      sounding.add(sound);
      await sound.start(Math.max(0, now() - (due - LEAD_SEC)) + START_SEC);
      let told = -1;
      let next: Promise<Drawn> | null = null;
      for (; !stopped; await sleep(LOOK_MS)) {
        // The Mac paused it (a media key, headphones unplugged): the click goes on in a fresh file.
        if (sound.halted()) break;
        const at = Math.floor((now() - due) / beat + 1e-6);
        if (at >= 0 && at !== told && at < n) onBeat((index + (told = at)) % p.beats);
        if (at >= n - 1) break;
        const changed = pace().bpm !== p.bpm || pace().beats !== p.beats;
        if (changed && at >= 0) break;
        if (!next && due + n * beat - now() < READY_SEC + LEAD_SEC) {
          const from = index + n;
          next = open(from, n, p).then((sound) => ({ sound, index: from, bpm: p.bpm }));
        }
      }
      ahead = await next;
      const played = Math.min(n, Math.max(0, told) + 1);
      // The click just struck rings out before its file goes, but its next one must not sound beside the new file's first.
      const last = sound;
      setTimeout(() => (last.stop(), sounding.delete(last)), Math.max(0, Math.min(110, (due + played * beat - now()) * 1000 - 30)));
      index += played;
      due += (played - 1) * beat + 60 / pace().bpm;
      // Slept through (a hidden page): on from the next beat still to come, the bar kept.
      const step = 60 / pace().bpm;
      const missed = Math.max(0, Math.ceil((now() + START_SEC - due) / step));
      index += missed;
      due += missed * step;
    }
    ahead?.sound.stop();
  }
  run().catch((err: unknown) => !stopped && (stop(), onProblem(err)));
  return stop;
}
