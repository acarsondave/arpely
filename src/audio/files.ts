/*
 * Sound for Safari on a Mac, played as files. While a page holds an AudioContext that has ever run, even a suspended one,
 * Safari asks the Mac's output for 128-frame buffers (WebKit's MediaSessionManagerCocoa; latencyHint changes nothing). Some
 * Macs miss that deadline over and over, the likely reason they play silence. So what only plays is drawn in an
 * OfflineAudioContext, which doesn't count, and handed to an audio element. Every other browser keeps its AudioContext: it starts sooner and changes tempo at once.
 */
import { SoundProblem } from './speaker';

/** Safari on a Mac. iPhones and iPads run on their own hardware's buffers, and need the context for their silent switch. */
export const playsFiles = () =>
  typeof navigator !== 'undefined' && /^Apple/.test(navigator.vendor ?? '') && !navigator.maxTouchPoints && typeof Audio !== 'undefined';

/** What the guitar's recordings are decoded at. */
const RATE = 48_000;

/** Draws `sec` seconds of sound into a file. `draw` may keep scheduling through the context's own suspend(). */
export async function render(sec: number, draw: (c: OfflineAudioContext) => unknown): Promise<Blob> {
  const c = new OfflineAudioContext(1, Math.ceil(sec * RATE), RATE);
  await draw(c);
  return wav((await c.startRendering()).getChannelData(0));
}

export function wav(samples: Float32Array): Blob {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.max(-1, Math.min(1, samples[i] ?? 0)) * 32_767;
  const head = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) => [...s].forEach((ch, i) => head.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF');
  head.setUint32(4, 36 + pcm.byteLength, true);
  text(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, RATE, true);
  head.setUint32(28, RATE * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  text(36, 'data');
  head.setUint32(40, pcm.byteLength, true);
  return new Blob([head, pcm], { type: 'audio/wav' });
}

/** More than can sound at once: notes tapped as fast as a hand can in the riff editor, each ringing 1.6 s. */
const POOL = 12;
const TAPS = ['pointerdown', 'pointerup', 'click', 'keydown'] as const;
let idle: HTMLAudioElement[] = [];
let unlocked = false;

/**
 * Safari lets an element play by itself once it was loaded inside a press, and a sound is drawn after its press is over.
 * So the first press readies them all. False outside a press, which Safari before 16.4 can only tell by the `press` event.
 */
export function unlockFiles(press?: Event): boolean {
  if (unlocked) return true;
  if (!(navigator.userActivation?.isActive ?? press)) return false;
  unlocked = true;
  idle = Array.from({ length: POOL }, () => new Audio());
  for (const el of idle) el.load();
  for (const type of TAPS) removeEventListener(type, unlockFiles, true);
  return true;
}
if (typeof window !== 'undefined' && playsFiles()) for (const type of TAPS) addEventListener(type, unlockFiles, true);

/** A file longer than this sometimes fails to load in WebKit, though nothing is wrong with it. */
export const MAX_SEC = 20;
const LOAD_TRIES = 3;
/** Silence a file starts with when its sound may be unwanted by the time it starts: a stop within it is never heard. */
export const LEAD_SEC = 0.01;
/** Stopped this soon after its start was noticed, it was never wanted: a fade would only make it longer. */
const UNWANTED_MS = 15;
/** A speaker can take a second or two to wake; past this it isn't coming. */
const START_MS = 2500;
const POLL_MS = 4;
const FADE_STEP_MS = 8;
export const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

export type FileSound = {
  el: HTMLAudioElement;
  /** Seconds into the file, kept once it is over. */
  now: () => number;
  /** Starts it `from` seconds in. Resolves once its clock moves; rejects with a SoundProblem. */
  start: (from?: number) => Promise<void>;
  /** Fades it out and lets the element go. */
  stop: (fade?: number) => void;
  over: () => boolean;
  /** Paused by the Mac: a media key, or headphones unplugged. */
  halted: () => boolean;
};

/**
 * The whole file as an address. Of a blob: address Safari's player asks the page for each piece, and when a play() comes
 * before the last one, the page can be waiting for the player: both then stand still until the player gives up, 10 s later.
 */
const address = (file: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(new SoundProblem('stuck', { cause: reader.error }));
    reader.readAsDataURL(file);
  });

/** Loads `url`, again if it fails. */
async function load(el: HTMLAudioElement, url: string) {
  for (let tries = LOAD_TRIES; ; tries--) {
    const failed = await new Promise<unknown>((done) => {
      el.onloadedmetadata = () => done(null);
      el.onerror = () => done(el.error ?? true);
      setTimeout(() => done('It never loaded'), START_MS);
      el.src = url;
    });
    if (!failed) return;
    if (tries === 1) throw new SoundProblem('stuck', { cause: failed });
  }
}

/** Puts a file on an element, ready to start. `ended` is called when it has played to its end or the Mac paused it. */
export async function openFile(file: Blob, ended?: () => void): Promise<FileSound> {
  unlockFiles();
  const url = await address(file);
  const el = idle.pop() ?? new Audio();
  let freed = false;
  let started = false;
  let noticed = 0;
  let halted = false;
  let last = 0;
  const free = () => {
    if (freed) return;
    freed = true;
    last = el.currentTime;
    el.onended = el.onpause = el.onerror = el.onloadedmetadata = null;
    el.pause();
    el.removeAttribute('src');
    el.load();
    idle.push(el);
  };
  el.volume = 1;
  el.playbackRate = 1;
  await load(el, url).catch((err: unknown) => {
    free();
    throw err;
  });
  el.onended = () => {
    free();
    ended?.();
  };
  el.onpause = () => {
    if (!started || el.ended) return;
    halted = true;
    free();
    ended?.();
  };
  return {
    el,
    now: () => (freed ? last : el.currentTime),
    async start(from = 0) {
      if (freed) return;
      if (Math.abs(el.currentTime - from) > 0.01) el.currentTime = from;
      const at = el.currentTime;
      let refused: unknown;
      el.play().catch((err: unknown) => (refused = err ?? true));
      for (const until = performance.now() + START_MS; performance.now() < until && !refused; ) {
        if (freed || el.currentTime > at) {
          started = true;
          noticed = performance.now();
          return;
        }
        await sleep(POLL_MS);
      }
      if (freed) return;
      free();
      throw new SoundProblem('stuck', { cause: refused });
    },
    stop(fade = 0) {
      if (freed) return;
      const from = el.volume;
      // A hidden page's timers run once a second, too slow for a fade.
      if (!started || document.hidden || performance.now() - noticed < UNWANTED_MS) return free();
      const steps = Math.round((fade * 1000) / FADE_STEP_MS);
      const step = (k: number) => {
        if (freed) return;
        if (k >= steps) return free();
        el.volume = from * (1 - (k + 1) / (steps + 1));
        setTimeout(() => step(k + 1), FADE_STEP_MS);
      };
      step(0);
    },
    over: () => freed || (started && el.paused),
    halted: () => halted || (!freed && started && el.paused && !el.ended),
  };
}
