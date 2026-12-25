import { StrumDetector } from 'ear-engine';
import { CLICKS, clickWave } from './click';
import { SampleClock } from './sampleClock';

/** A strum this close to its click counts as in time: the green band on the groove rail. */
export const IN_TIME_MS = 30;
/** The longest StrumEar takes to report a strum after it is played (half within 40 ms): until then its click can't be called missed. */
export const REPORT_SEC = 0.08;
/** The longest way back from speaker to mic the ear looks for the click: Bluetooth runs to about 250 ms. */
const MAX_LATENCY_SEC = 0.4;
/** Clicks heard before the ear may say it can't hear them: 15 s at 80 bpm. The phases need at least 10 to clear HEARD_Z. */
export const DEAF_AFTER = 20;
/** The ear decides from the latest this many clicks, so a noisy start ages out. */
const KEEP = 32;
/**
 * Rayleigh statistic the click's phase must reach at one lag: how far the clicks' phases agree beyond
 * chance. Room noise and strums peak near 7 across the window's lags (groove.test.ts).
 */
const HEARD_Z = 10;
/** Evaluations in a row the same lag (±1 bin) must clear HEARD_Z before the ear locks: one lucky peak isn't a click. */
const CONFIRM = 3;
/** The click partial the ear listens for (click.ts puts one at 2600 Hz). */
const LISTEN_HZ = 2600;
/** Samples per decimated bin: about 0.33 ms at 48 kHz, finer than any timing the drill reports. */
const DECIMATE = 16;

type Complex = { re: Float32Array; im: Float32Array };

/**
 * Hears the app's own click through the mic to find the latency of the round trip (speaker, room, mic).
 *
 * Every click is played at a known sample on the context clock, so the mic after each click is matched
 * against the click's own shape at every lag in the window. At the true lag every click comes back with
 * the same phase; room noise and strums, which land a few ms apart and so at a random phase at 2.6 kHz,
 * don't. The ear asks only that the phases agree, not that the click be loud, so a quiet laptop mic needs
 * more clicks, not a level floor it never reaches (the 6 Dec gap) and a loud strum can't stand in for it.
 */
export class ClickEar {
  /** Seconds from a click being scheduled to it reaching the mic; null until heard. */
  latency: number | null = null;
  /** Clicks whose whole window has been heard. */
  clicks = 0;
  private readonly sampleRate: number;
  private readonly window: number;
  private readonly kernel: Complex;
  private pending: { sample: number; samples: Float32Array }[] = [];
  /** Unit phasors of each heard click's match, per lag. */
  private heard: Complex[] = [];
  /** The lag that cleared HEARD_Z last time and how many evaluations in a row it has held. */
  private streak: { lag: number; n: number } | null = null;

  constructor(sampleRate: number, beatSec: number) {
    this.sampleRate = sampleRate;
    // A window past the next click would catch that click too and find it a beat late.
    const window = Math.min(MAX_LATENCY_SEC, beatSec * 0.9);
    this.window = Math.floor((window * sampleRate) / DECIMATE) * DECIMATE;
    this.kernel = baseband(clickWave(sampleRate), sampleRate);
  }

  /** The ear listens after this click. `at` is its time on the context clock. */
  expect(at: number) {
    // Once heard the ear stops listening, so a window per click would only pile up.
    if (this.latency !== null) return;
    this.pending.push({ sample: Math.round(at * this.sampleRate), samples: new Float32Array(this.window) });
  }

  /**
   * The mic stopped (a pause): windows still filling would be completed with audio from after the gap, at
   * the wrong offset from their click. Drop them; the clicks booked after the resume bring their own.
   */
  gap() {
    this.pending = [];
  }

  /** True once the ear has heard enough clicks to say the mic can't hear them. */
  get deaf() {
    return this.latency === null && this.clicks >= DEAF_AFTER;
  }

  push(block: Float32Array, at: number) {
    if (this.latency !== null) return;
    const start = Math.round(at * this.sampleRate);
    const end = start + block.length;
    let done = 0;
    for (const { sample, samples } of this.pending) {
      const from = Math.max(start, sample);
      const to = Math.min(end, sample + this.window);
      for (let s = from; s < to; s++) samples[s - sample] = block[s - start] ?? 0;
      if (sample + this.window <= end) done++;
    }
    if (!done) return;
    for (const { samples } of this.pending.slice(0, done)) this.heard.push(phases(match(baseband(samples, this.sampleRate), this.kernel)));
    this.pending = this.pending.slice(done);
    this.heard = this.heard.slice(-KEEP);
    this.clicks += done;
    const lag = this.find();
    this.streak = lag === null ? null : this.streak && Math.abs(lag - this.streak.lag) <= 1 ? { lag, n: this.streak.n + 1 } : { lag, n: 1 };
    if (this.streak && this.streak.n >= CONFIRM) this.latency = (this.streak.lag * DECIMATE) / this.sampleRate;
  }

  /** The lag bin the heard clicks agree on, or null while none clears HEARD_Z. */
  private find(): number | null {
    const lags = this.heard[0]?.re.length ?? 0;
    let best = 0;
    let at = 0;
    for (let l = 0; l < lags; l++) {
      let re = 0;
      let im = 0;
      let power = 0;
      for (const h of this.heard) {
        const r = h.re[l] ?? 0;
        const i = h.im[l] ?? 0;
        re += r;
        im += i;
        power += r * r + i * i;
      }
      const z = power ? (re * re + im * im) / power : 0;
      if (z > best) {
        best = z;
        at = l;
      }
    }
    return best >= HEARD_Z ? at : null;
  }
}

/** The signal mixed down from LISTEN_HZ and averaged over DECIMATE samples: its envelope and phase at the click's pitch. */
function baseband(x: Float32Array, sampleRate: number): Complex {
  const n = Math.floor(x.length / DECIMATE);
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  const w = (2 * Math.PI * LISTEN_HZ) / sampleRate;
  for (let i = 0; i < n * DECIMATE; i++) {
    const b = (i / DECIMATE) | 0;
    const v = x[i] ?? 0;
    re[b] = (re[b] ?? 0) + v * Math.cos(w * i);
    im[b] = (im[b] ?? 0) - v * Math.sin(w * i);
  }
  return { re, im };
}

/** x matched against the kernel at every lag: x · conj(kernel). */
function match(x: Complex, k: Complex): Complex {
  const lags = Math.max(0, x.re.length - k.re.length);
  const re = new Float32Array(lags);
  const im = new Float32Array(lags);
  for (let l = 0; l < lags; l++) {
    let r = 0;
    let i = 0;
    for (let j = 0; j < k.re.length; j++) {
      const xr = x.re[l + j] ?? 0;
      const xi = x.im[l + j] ?? 0;
      const kr = k.re[j] ?? 0;
      const ki = k.im[j] ?? 0;
      r += xr * kr + xi * ki;
      i += xi * kr - xr * ki;
    }
    re[l] = r;
    im[l] = i;
  }
  return { re, im };
}

/** Each value scaled to length 1: only its phase is kept, so a loud strum counts no more than room noise. */
function phases(x: Complex): Complex {
  for (let l = 0; l < x.re.length; l++) {
    const m = Math.hypot(x.re[l] ?? 0, x.im[l] ?? 0) || 1;
    x.re[l] = (x.re[l] ?? 0) / m;
    x.im[l] = (x.im[l] ?? 0) / m;
  }
  return x;
}

/**
 * Strums on the context clock: ear-engine's strum detector on the mic, told the click's tones so the
 * metronome coming back through the mic is not heard as a strum.
 */
export class StrumEar {
  private readonly sampleRate: number;
  private readonly detector: StrumDetector;
  private readonly clock = new SampleClock();

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
    this.detector = new StrumDetector({ sampleRate, clickHz: CLICKS.strum.partials });
  }

  /** Returns the strums found in this block, as context times. A strum is found within REPORT_SEC of being played. */
  push(block: Float32Array, at: number): number[] {
    if (this.clock.gap(block, this.sampleRate, at)) this.detector.reset();
    const strums: number[] = [];
    this.detector.push(block, (t) => strums.push(this.clock.origin + t));
    return strums;
  }
}

/** Where a strum, already moved back by the latency, lands on a grid of steps from `start`: the step and how far off, in ms. */
export function place(t: number, start: number, step: number) {
  const index = Math.round((t - start) / step);
  return { index, ms: (t - start - index * step) * 1000 };
}

/** The tally of a Strum timing take: one down strum on every click. */
export type TimingTally = {
  /** Offset of the strum nearest each click, in ms, by click: negative is ahead. */
  hits: Map<number, number>;
};

/** Adds a strum (context time, latency taken off) to the take; the one nearest its click wins. */
export function tallyStrum(tally: TimingTally, t: number, start: number, beat: number) {
  const { index, ms } = place(t, start, beat);
  if (index < 0) return;
  const had = tally.hits.get(index);
  if (had === undefined || Math.abs(ms) < Math.abs(had)) tally.hits.set(index, ms);
}

/** Below this many strums the take says too little to score (the result's withheld state). */
export const MIN_STRUMS = 8;

/**
 * Percent of clicks met in time, from the first strum heard to the last click: a skipped click is not
 * in time. Null when too few strums were heard to say.
 */
export function inTimePercent(tally: TimingTally, lastClick: number): number | null {
  if (tally.hits.size < MIN_STRUMS) return null;
  const heard = [...tally.hits.keys()];
  // A strum counts as soon as it is heard, which can be before its click is `lastClick`: its click counts with it.
  const clicks = Math.max(lastClick, ...heard) - Math.min(...heard) + 1;
  let ok = 0;
  for (const ms of tally.hits.values()) if (Math.abs(ms) <= IN_TIME_MS) ok++;
  return Math.round((100 * ok) / clicks);
}
