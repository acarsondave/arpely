import { STRINGS } from './finderQuiz';
import { evenness, playedBpm } from './scales';

/** Spider: fingers 1-2-3-4 a fret each, a string at a time, low E to high e and back down. */
export const SPIDER_FRETS = [1, 3, 5, 7] as const;
export const SPIDER_BPM = { min: 40, max: 160, step: 4 } as const;
/** The ramp: this many clean bars in a row, then the click steps up by SPIDER_BPM.step. */
const RAMP_BARS = 4;
/** A bar is one string: four notes, one to a click. */
export const BAR = 4;
/** With the click on, a clean bar is also played within this share of the click's tempo, or 40 bpm against a 160 click would bank 160. */
const ON_TEMPO = 0.1;
/** A gap over this many beats is a stop, not an uneven note: it's left out of the timing. */
const STOP_BEATS = 2.5;

export type SpiderConfig = { fret: number; bpm: number; click: boolean; ramp: boolean };
export const SPIDER_START: SpiderConfig = { fret: 1, bpm: 60, click: true, ramp: false };

const clampBpm = (n: number) => Math.min(SPIDER_BPM.max, Math.max(SPIDER_BPM.min, Math.round(n / SPIDER_BPM.step) * SPIDER_BPM.step));

/** A stored setup back to a config; anything missing or out of range takes the start's value. */
export function asSpiderConfig(v: unknown): SpiderConfig {
  if (!v || typeof v !== 'object') return SPIDER_START;
  const o = v as Record<string, unknown>;
  const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
  return {
    fret: (SPIDER_FRETS as readonly unknown[]).includes(o.fret) ? (o.fret as number) : SPIDER_START.fret,
    bpm: typeof o.bpm === 'number' && Number.isFinite(o.bpm) ? clampBpm(o.bpm) : SPIDER_START.bpm,
    click: bool(o.click, SPIDER_START.click),
    ramp: bool(o.ramp, SPIDER_START.ramp),
  };
}

export type SpiderNote = { s: number; f: number; midi: number; finger: number };
const openMidi = (s: number) => (STRINGS[s] as { midi: number }).midi;

/** One loop, twelve bars: up the six strings with fingers 1-4, then back down with 4-1. */
export function spiderSequence(fret: number): SpiderNote[] {
  const out: SpiderNote[] = [];
  const note = (s: number, i: number) => out.push({ s, f: fret + i, midi: openMidi(s) + fret + i, finger: i + 1 });
  for (let s = 5; s >= 0; s--) for (let i = 0; i < BAR; i++) note(s, i);
  for (let s = 0; s <= 5; s++) for (let i = BAR - 1; i >= 0; i--) note(s, i);
  return out;
}

/** A finished bar: how even it was, whether every note was heard, its played tempo, the click's, and whether the click sounded (it can be stopped mid-run). */
type Bar = { even: number | null; clean: boolean; played: number | null; tempo: number; clicked: boolean };

/** The follower. `at` counts notes from the start and loops over the sequence; it only moves forward. */
export type Run = {
  at: number;
  /** The current bar's notes heard, by slot. */
  got: boolean[];
  /** When they were heard; a pause drops these so the stop never reads as one long gap. */
  times: (number | null)[];
  /** The note before the bar's first, for the gap into it. */
  lead: number | null;
  tempo: number;
  bars: Bar[];
  streak: number;
  bestStreak: number;
  heard: number;
  /** Where each tempo started: [bar index, bpm]. */
  steps: [number, number][];
};

const emptyBar = () => ({ got: Array<boolean>(BAR).fill(false), times: Array<number | null>(BAR).fill(null) });
export const freshRun = (bpm: number): Run => ({ at: 0, ...emptyBar(), lead: null, tempo: bpm, bars: [], streak: 0, bestStreak: 0, heard: 0, steps: [[0, bpm]] });

/** How far ahead a heard note may land: a dropped note or two is passed over; anything else is ignored. */
const SKIP_AHEAD = 2;
/** A note k ahead is a skip only once k + 0.5 gaps of this share of a beat have passed since the last note heard
    (the half keeps a skip from passing at a normal gap): too soon, it's a slip, not notes gone missing. */
const SKIP_BEATS = 0.5;

/** When the last note was heard, if it still times anything: the current bar's latest, else the lead into it. */
const lastHeard = (r: Run) => r.times.findLast((x) => x != null) ?? r.lead;

function closeBar(r: Run, cfg: Pick<SpiderConfig, 'click' | 'ramp'>): Run {
  const gaps: number[] = [];
  let prev = r.lead;
  for (const t of r.times) {
    if (t != null && prev != null && t - prev <= (STOP_BEATS * 60) / r.tempo) gaps.push(t - prev);
    prev = t;
  }
  const played = playedBpm(gaps);
  const onTempo = !cfg.click || (played !== null && Math.abs(played - r.tempo) <= r.tempo * ON_TEMPO);
  const clean = r.got.every(Boolean) && onTempo;
  const bars = [...r.bars, { even: evenness(gaps), clean, played, tempo: r.tempo, clicked: cfg.click }];
  const streak = clean ? r.streak + 1 : 0;
  let { tempo, steps } = r;
  if (clean && cfg.click && cfg.ramp && streak % RAMP_BARS === 0 && tempo < SPIDER_BPM.max) {
    tempo = Math.min(SPIDER_BPM.max, tempo + SPIDER_BPM.step);
    steps = [...steps, [bars.length, tempo]];
  }
  return { ...r, ...emptyBar(), lead: r.times[BAR - 1] ?? null, bars, streak, bestStreak: Math.max(r.bestStreak, streak), tempo, steps };
}

/**
 * A heard note at `t` seconds. The next note, or one up to SKIP_AHEAD past it once there's been time to
 * play those between (they count as not heard), moves the run on; anything else is ignored, so a missed
 * or stray note never stops it.
 */
export function hearSpider(seq: readonly SpiderNote[], run: Run, midi: number, t: number, cfg: Pick<SpiderConfig, 'click' | 'ramp'>): Run {
  const n = seq.length;
  // A double pick, or the last note still ringing, is not the next one. The turnarounds repeat a note on
  // purpose, so a repeat that is the next note counts.
  if (run.at > 0 && seq[(run.at - 1) % n]?.midi === midi && seq[run.at % n]?.midi !== midi) return run;
  let ahead = -1;
  for (let k = 0; k <= SKIP_AHEAD && ahead < 0; k++) if (seq[(run.at + k) % n]?.midi === midi) ahead = k;
  if (ahead < 0) return run;
  const last = lastHeard(run);
  if (ahead > 0 && last != null && t - last < ((ahead + 0.5) * SKIP_BEATS * 60) / run.tempo) return run;
  let r = run;
  for (let k = 0; k <= ahead; k++) {
    if (k === ahead) {
      const slot = r.at % BAR;
      r = { ...r, got: r.got.map((x, i) => x || i === slot), times: r.times.map((x, i) => (i === slot ? t : x)) };
    }
    r = { ...r, at: r.at + 1 };
    if (r.at % BAR === 0) r = closeBar(r, cfg);
  }
  return { ...r, heard: r.heard + 1 };
}

/** Before a pause: the timing so far is dropped, and what was heard stays. */
export const pauseRun = (r: Run): Run => ({ ...r, times: r.times.map(() => null), lead: null });

/** A tempo set by hand mid-run: the bar under way carries on at it, marked as a new step like a ramp's. */
export function retune(r: Run, bpm: number): Run {
  const tempo = clampBpm(bpm);
  if (tempo === r.tempo) return r;
  // Before the first bar it's still the starting tempo. After that a change is a step, and stays one even
  // back at the start tempo: one step means "never changed", which brings back the count-in mid-run.
  // Two changes inside one bar leave one step, so the bar labels never stack two tempos on one bar.
  if (r.bars.length === 0) return { ...r, tempo, steps: [[0, tempo]] };
  const steps = r.steps.length > 1 && r.steps.at(-1)?.[0] === r.bars.length ? r.steps.slice(0, -1) : r.steps;
  return { ...r, tempo, steps: [...steps, [r.bars.length, tempo]] };
}

/**
 * The best clean tempo: the fastest clean bar, at the click's tempo for a bar the click sounded through
 * (that's the tempo set), at the tempo played for one without it. Null before a clean bar.
 */
export function bestClean(r: Run): number | null {
  const tempos = r.bars.filter((b) => b.clean).map((b) => (b.clicked ? b.tempo : b.played)).filter((x): x is number => x != null);
  return tempos.length ? Math.max(...tempos) : null;
}

/** Evenness over the whole run: the mean of the bars that have one. */
export function runEvenness(r: Run): number | null {
  const v = r.bars.map((b) => b.even).filter((x): x is number => x != null);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

/** Notes a minute over the time played; null under five seconds, when a rate means little. */
export const notesPerMin = (heard: number, seconds: number) => (seconds < 5 ? null : Math.round((heard / seconds) * 60));
