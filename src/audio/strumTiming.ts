import { useEffect, useRef, useState } from 'react';
import { audioInput, inputScript } from './browser';
import { useDrillRecord } from './drillRecord';
import { ClickEar, IN_TIME_MS, REPORT_SEC, StrumEar, inTimePercent, tallyStrum, type TimingTally } from './groove';
import { newPatternTally, patternScore, tallyPatternStrum, type PatternTally, type StrumPattern } from './pattern';

/** How far ahead the metronome books clicks on the context clock: covers a timer that fires late. */
const LOOKAHEAD_SEC = 0.12;
/** How often the scheduler wakes. */
const TICK_MS = 25;
/** How long the check beside the arrow holds after an in-time strum: under a beat at 200 bpm. */
const HOLD_MS = 250;
/** No strum for this long counts as quiet time; a take that is mostly quiet isn't kept. */
const QUIET_MS = 6000;
/** Clicks in a 4/4 bar: the first of each is accented. */
export const BAR = 4;
/** Scripted strums (fixture mode) arrive this far apart. */
const SCRIPT_STEP_MS = 120;

type ClickState = 'heard' | 'waiting' | 'deaf';

type Graph = NonNullable<typeof audioInput.clock>;
type Ears = { click: ClickEar; strum: StrumEar };
/** A strum as the mic heard it, the grid start it was heard on, and the stretch of clicks (heard clock) it may score against. */
type Raw = { t: number; start: number; from: number; to: number };
/**
 * One take's click grid, kept across a pause so a resumed take skips no clicks. `raw` keeps every strum
 * as heard, so the whole take can be placed again when the ear finds the real latency.
 */
type Grid = { key: string; ears: Ears | null; start: number; booked: number; next: number; raw: Raw[]; latency: number | null };

const newGrid = (key: string): Grid => ({ key, ears: null, start: 0, booked: 0, next: 0, raw: [], latency: null });

/**
 * The strums with `latency` taken off, dropping any outside their stretch, moved onto a grid starting at
 * `start` (a resume restarts the clock, so a strum keeps its click index, not its time).
 */
function placed(raw: readonly Raw[], latency: number, start: number) {
  const out: number[] = [];
  for (const r of raw) {
    const heard = r.t - latency;
    if (heard >= r.from && heard <= r.to) out.push(heard - r.start + start);
  }
  return out;
}

/**
 * Plays the click every `beat` on the context clock (accenting the first of every `bar`), finds the
 * speaker-to-mic latency by hearing that click (ClickEar), and hands each strum, latency taken off, to
 * `strum`. Until the ear has heard the click the browser's own latency stands in; with neither, strums
 * wait unscored. Whenever the latency in use changes, `replace` gets the whole take placed again, so one
 * take never mixes two latencies. `tick` runs every scheduler wake with the context time, the latency in
 * use, the click's state and the quiet time since the last wake. Returns the stop.
 */
function runGrid(
  graph: Graph,
  grid: Grid,
  beat: number,
  bar: number,
  on: { strum: (heard: number) => void; replace: (heard: number[]) => void; tick: (now: number, latency: number, click: ClickState, quietMs: number) => void },
) {
  // A resume: windows the pause cut short would be finished with later audio, so they go.
  if (grid.ears) grid.ears.click.gap();
  grid.ears ??= { click: new ClickEar(graph.sampleRate, beat), strum: new StrumEar(graph.sampleRate) };
  const ears = grid.ears;
  // A resumed take carries on the same grid: the next click keeps its index, so a pause skips no clicks.
  const first = graph.now() + LOOKAHEAD_SEC;
  grid.next = first;
  grid.start = first - grid.booked * beat;
  let lastSound = performance.now();
  let quietFrom = lastSound;
  const latency = () => ears.click.latency ?? graph.latency();

  const book = () => {
    const now = graph.now();
    while (grid.next < now + LOOKAHEAD_SEC) {
      // After a stalled timer the missed clicks would be booked in the past and play as one burst: skip them.
      if (grid.next >= now) {
        graph.click(grid.next, grid.booked % bar === 0);
        ears.click.expect(grid.next);
      }
      grid.booked++;
      grid.next += beat;
    }
    const t = performance.now();
    const quiet = t - lastSound >= QUIET_MS;
    on.tick(now, latency() ?? 0, ears.click.latency !== null ? 'heard' : ears.click.deaf ? 'deaf' : 'waiting', quiet ? t - quietFrom : 0);
    quietFrom = t;
  };
  const scheduler = setInterval(book, TICK_MS);
  book();

  const stop = audioInput.onBlock((block, _rate, at) => {
    ears.click.push(block, at);
    const inUse = latency();
    // outputLatency can drift by fractions of a ms; only a real change places the take again.
    if (inUse !== null && (grid.latency === null || Math.abs(inUse - grid.latency) > 0.001)) {
      grid.latency = inUse;
      on.replace(placed(grid.raw, inUse, grid.start));
    }
    for (const t of ears.strum.push(block, at)) {
      lastSound = performance.now();
      // Before the first click of this stretch, or past the last one booked: not meant for any click.
      const raw = { t, start: grid.start, from: first - beat / 2, to: grid.next - beat / 2 };
      grid.raw.push(raw);
      if (inUse === null) continue;
      const [heard] = placed([raw], inUse, grid.start);
      if (heard !== undefined) on.strum(heard);
    }
  });
  return () => {
    stop();
    clearInterval(scheduler);
  };
}

/**
 * The live clock. Not live any more is a race the mic's own state change settles with a re-render;
 * live with no clock is a broken invariant, and a drill that waited on it would sit on "waiting" for good.
 */
function liveClock(): Graph | null {
  const graph = audioInput.clock;
  if (!graph && audioInput.getState().status === 'live') throw new Error('The mic is live but its audio clock is missing');
  return graph;
}

/** A take keyed by tempo and attempt: a new key starts it over. */
function useTake<V>(key: string, fresh: () => V) {
  const [view, setView] = useState(fresh);
  const [viewKey, setViewKey] = useState(key);
  if (viewKey !== key) {
    setViewKey(key);
    setView(fresh());
  }
  return [view, setView] as const;
}

export type StrumTimingView = {
  /** Percent of clicks met in time, from the first strum; null until enough strums to say. */
  percent: number | null;
  /** Each strum's offset from its click in ms, by click: negative is ahead. */
  hits: number[];
  /** The click each of `hits` was met on, counted from the take's first click (a pause skips none). */
  clicks: number[];
  fx: 'listening' | 'heard';
  /** Bumped by every strum, so the verdict replays. */
  beat: number;
  /** The click being heard from the speaker now, counted from the take's first; -1 before it. */
  at: number;
  /** Whether the mic hears the click: heard, still listening for it, or given up. */
  click: ClickState;
  quietMs: number;
};

const freshTiming = (): StrumTimingView => ({ percent: null, hits: [], clicks: [], fx: 'listening', beat: 0, at: -1, click: 'waiting', quietMs: 0 });

/** The tally's offsets in click order, with the click each was met on. */
function byClick(tally: TimingTally): Pick<StrumTimingView, 'hits' | 'clicks'> {
  const rows = [...tally.hits.entries()].sort((a, b) => a[0] - b[0]);
  return { hits: rows.map(([, m]) => m), clicks: rows.map(([k]) => k) };
}

/** Where the strums sit against the click: the mean offset and the spread (standard deviation), in ms. */
export function grooveOf(hits: readonly number[]): { mean: number; spread: number } {
  if (!hits.length) return { mean: 0, spread: 0 };
  const mean = hits.reduce((a, b) => a + b, 0) / hits.length;
  const spread = Math.sqrt(hits.reduce((a, b) => a + (b - mean) ** 2, 0) / hits.length);
  return { mean, spread };
}

/**
 * Strum timing on the app's mic while `running`: the click at `bpm` (when `clickOn`), each strum scored
 * against the click it was meant for. `epoch` starts a new take (Again, Try again).
 */
export function useStrumTiming(bpm: number, { running, clickOn, epoch, over = false }: { running: boolean; clickOn: boolean; epoch: number; over?: boolean }): StrumTimingView {
  const beat = 60 / bpm;
  const key = `${bpm}|${epoch}`;
  const take = useRef<{ grid: Grid; tally: TimingTally } | null>(null);
  const [view, setView] = useTake(key, freshTiming);
  const record = useDrillRecord(key, epoch, over);

  useEffect(() => {
    if (!running || !clickOn) return;
    if (take.current?.grid.key !== key) take.current = { grid: newGrid(key), tally: { hits: new Map() } };
    const { grid, tally } = take.current;
    const script = inputScript?.timing;
    if (script) {
      // Fixture mode: the take arrives strum by strum, as the ear would score it, on a short clock.
      const ids = [
        setTimeout(() => setView((v) => ({ ...v, click: script.click }))),
        ...script.hits.map((ms, i) =>
          setTimeout(() => {
            tally.hits.set(i, ms);
            const hits = script.hits.slice(0, i + 1);
            setView((v) => ({ ...v, hits, clicks: hits.map((_, k) => k), percent: inTimePercent(tally, i), fx: Math.abs(ms) <= IN_TIME_MS ? 'heard' : 'listening', beat: v.beat + 1, at: i }));
          }, (i + 1) * SCRIPT_STEP_MS),
        ),
      ];
      return () => ids.forEach(clearTimeout);
    }

    const graph = liveClock();
    if (!graph) return;
    const log = record.start(() => ({ kind: 'strum-timing', targets: [], pool: [], capo: null, bpm: Math.round(60 / beat), settings: { inTimeMs: IN_TIME_MS } }), { key, epoch });
    let hold: ReturnType<typeof setTimeout> | undefined;
    const stop = runGrid(graph, grid, beat, BAR, {
      tick: (now, latency, click, quiet) => {
        // The last click whose strum, late but in time, would have been reported by now.
        const percent = inTimePercent(tally, Math.floor((now - latency - grid.start - IN_TIME_MS / 1000 - REPORT_SEC) / beat));
        // The beat dots follow the click as it's heard from the speaker, like the pattern's cursor.
        const heardAt = now - (graph.latency() ?? 0) - grid.start;
        const at = heardAt < 0 ? -1 : Math.floor(heardAt / beat);
        setView((v) => (v.percent === percent && v.click === click && v.at === at && !quiet ? v : { ...v, percent, click, at, quietMs: v.quietMs + quiet }));
      },
      replace: (heard) => {
        tally.hits.clear();
        for (const h of heard) tallyStrum(tally, h, grid.start, beat);
        log.event({ kind: 'rescored', strums: heard.length });
        setView((v) => ({ ...v, ...byClick(tally) }));
      },
      strum: (heard) => {
        tallyStrum(tally, heard, grid.start, beat);
        const since = heard - grid.start;
        const ms = tally.hits.get(Math.round(since / beat));
        // Raw offset from the nearest click, and what the tally kept for that click (null: not scored).
        log.event({ kind: 'timing', bpm: Math.round(60 / beat), offsetMs: Math.round((since - Math.round(since / beat) * beat) * 1000), scoredMs: ms ?? null });
        if (ms === undefined) return;
        clearTimeout(hold);
        setView((v) => ({ ...v, ...byClick(tally), fx: Math.abs(ms) <= IN_TIME_MS ? 'heard' : 'listening', beat: v.beat + 1 }));
        hold = setTimeout(() => setView((v) => ({ ...v, fx: 'listening' })), HOLD_MS);
      },
    });
    return () => {
      stop();
      log.mark('stop');
      clearTimeout(hold);
      setView((v) => (v.fx === 'listening' ? v : { ...v, fx: 'listening' }));
    };
  }, [key, running, clickOn, beat, epoch, setView, record]);

  return view;
}

export type StrumPatternView = {
  /** Percent of the pattern's strokes met in time; null until enough strums to say. */
  percent: number | null;
  /** The downs are heard and the ups aren't. */
  quietUp: boolean;
  /** The slot the click is on now, within the bar; -1 before the first click. */
  slot: number;
  /** The click being heard now, counted from the take's first; -1 before it. */
  at: number;
  /** Strums heard, of any kind: the take scores nothing without them. */
  strums: number;
  click: ClickState;
  quietMs: number;
};

const freshPattern = (): StrumPatternView => ({ percent: null, quietUp: false, slot: -1, at: -1, strums: 0, click: 'waiting', quietMs: 0 });

/**
 * Strum patterns on the app's mic while `running`: the click on every beat (every count in 6/8), each
 * strum placed on the pattern's nearest slot and scored there. Strums can't be told apart by direction,
 * so a stroke is the strum on its slot: the ups are the strums between the clicks.
 */
export function useStrumPattern(pattern: StrumPattern, bpm: number, { running, clickOn, epoch, over = false }: { running: boolean; clickOn: boolean; epoch: number; over?: boolean }): StrumPatternView {
  const beat = 60 / bpm;
  const step = beat / pattern.perClick;
  const bar = pattern.strokes.length / pattern.perClick;
  const key = `${pattern.name}|${bpm}|${epoch}`;
  const take = useRef<{ grid: Grid; tally: PatternTally; strums: number } | null>(null);
  const [view, setView] = useTake(key, freshPattern);
  const record = useDrillRecord(key, epoch, over);

  useEffect(() => {
    if (!running || !clickOn) return;
    if (take.current?.grid.key !== key) take.current = { grid: newGrid(key), tally: newPatternTally(), strums: 0 };
    const current = take.current;
    const { grid, tally } = current;
    const n = pattern.strokes.length;
    const script = inputScript?.pattern;
    if (script) {
      // Fixture mode: the click walks the slots on a short clock, each slot's strum (ms off, or none) heard as it passes.
      const ids = [
        setTimeout(() => setView((v) => ({ ...v, click: script.click }))),
        ...script.slots.map((ms, i) =>
          setTimeout(() => {
            if (ms !== null) {
              tallyPatternStrum(tally, pattern, i * step + ms / 1000, 0, beat);
              current.strums++;
            }
            setView((v) => ({ ...v, ...patternScore(tally, pattern, i), slot: (i + 1) % n, at: Math.floor((i + 1) / pattern.perClick), strums: current.strums }));
          }, (i + 1) * SCRIPT_STEP_MS),
        ),
      ];
      return () => ids.forEach(clearTimeout);
    }

    const graph = liveClock();
    if (!graph) return;
    const log = record.start(() => ({ kind: 'strum-pattern', targets: [], pool: [], capo: null, bpm, settings: { pattern: pattern.name, strokes: pattern.strokes.join(''), perClick: pattern.perClick } }), { key, epoch });
    const stop = runGrid(graph, grid, beat, bar, {
      tick: (now, latency, click, quiet) => {
        // The cursor follows the click as it's heard from the speaker; scoring waits for that slot's strum to come back.
        const heardAt = now - (graph.latency() ?? 0) - grid.start;
        const slot = heardAt < 0 ? -1 : Math.floor(heardAt / step) % n;
        const at = heardAt < 0 ? -1 : Math.floor(heardAt / beat);
        const score = patternScore(tally, pattern, Math.floor((now - latency - grid.start) / step) - 1);
        setView((v) =>
          v.slot === slot && v.at === at && v.click === click && v.percent === score.percent && v.quietUp === score.quietUp && !quiet && v.strums === current.strums
            ? v
            : { ...v, ...score, slot, at, click, strums: current.strums, quietMs: v.quietMs + quiet },
        );
      },
      replace: (heard) => {
        tally.hits.clear();
        tally.extras.clear();
        for (const h of heard) tallyPatternStrum(tally, pattern, h, grid.start, beat);
        current.strums = heard.length;
        log.event({ kind: 'rescored', strums: heard.length });
      },
      strum: (heard) => {
        tallyPatternStrum(tally, pattern, heard, grid.start, beat);
        current.strums++;
        const since = heard - grid.start;
        const slot = Math.round(since / step);
        log.event({ kind: 'slot', slot, stroke: String(pattern.strokes[((slot % n) + n) % n] ?? ''), offsetMs: Math.round((since - slot * step) * 1000) });
      },
    });
    return () => {
      stop();
      log.mark('stop');
    };
  }, [key, running, clickOn, beat, step, bar, pattern, bpm, epoch, setView, record]);

  return view;
}
