import { useEffect, useRef, useState } from 'react';
import { audioInput, inputScript } from './browser';
import { useDrillRecord } from './drillRecord';
import { IN_TIME_MS, PICK_IN_TIME_MS, REPORT_SEC, inTimePercent, tallyStrum, type TimingTally } from './groove';
import { newPatternTally, patternScore, tallyPatternStrum, type PatternTally, type StrumPattern } from './pattern';
import { toTheEar } from './headphoneDelay';
import { measuredDelay } from './headphonePair';
import { isHeadset } from './headset';
import { headphones } from './soundOut';
import { newGrid, runGrid, type ClickState, type Graph, type Grid } from './strumGrid';

/** How long the check beside the arrow holds after an in-time strum: under a beat at 200 bpm. */
const HOLD_MS = 250;
/** Clicks in a 4/4 bar: the first of each is accented. */
export const BAR = 4;
/** Scripted strums (fixture mode) arrive this far apart. */
const SCRIPT_STEP_MS = 120;

/**
 * The live clock. Not live any more is a race the mic's own state change settles with a re-render;
 * live with no clock is a broken invariant, and a drill that waited on it would sit on "waiting" for good.
 */
function liveClock(): Graph | null {
  const graph = audioInput.clock;
  if (!graph && audioInput.getState().status === 'live') throw new Error('The mic is live but its audio clock is missing');
  return graph;
}

/** Seconds since the take's first click, as the player hears it. */
function heardSince(graph: Graph, grid: Grid, now: number, latency: number): number {
  const mic = audioInput.getState();
  return now - toTheEar(latency, graph.latency(), mic.status === 'live' && isHeadset(mic.device)) - grid.start;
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
  /** Every strum's offset from its click in ms, those a nearer one beat included. */
  offsets: number[];
  fx: 'listening' | 'heard';
  /** Bumped by every strum, so the verdict replays. */
  beat: number;
  /** The click being heard from the speaker now, counted from the take's first; -1 before it. */
  at: number;
  /** The last click `percent` counts: a little behind `at`, as its strum may still be on its way. */
  last: number;
  click: ClickState;
  quietMs: number;
};

const freshTiming = (): StrumTimingView => ({ percent: null, hits: [], clicks: [], offsets: [], fx: 'listening', beat: 0, at: -1, last: -1, click: 'waiting', quietMs: 0 });

/** The tally's offsets in click order, with the click each was met on. */
function byClick(tally: TimingTally): Pick<StrumTimingView, 'hits' | 'clicks' | 'offsets'> {
  const rows = [...tally.hits.entries()].sort((a, b) => a[0] - b[0]);
  return { hits: rows.map(([, m]) => m), clicks: rows.map(([k]) => k), offsets: [...tally.offsets] };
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
 * against the click it was meant for. `epoch` starts a new take (Again, Try again). `picks`: single
 * picks on one string instead of strums, which get a wider window.
 */
export function useStrumTiming(bpm: number, { running, clickOn, epoch, over = false, picks = false }: { running: boolean; clickOn: boolean; epoch: number; over?: boolean; picks?: boolean }): StrumTimingView {
  const beat = 60 / bpm;
  const inTimeMs = picks ? PICK_IN_TIME_MS : IN_TIME_MS;
  const key = `${bpm}|${epoch}`;
  const take = useRef<{ grid: Grid; tally: TimingTally } | null>(null);
  const [view, setView] = useTake(key, freshTiming);
  const record = useDrillRecord(key, epoch, over);

  useEffect(() => {
    if (!running || !clickOn) return;
    if (take.current?.grid.key !== key) take.current = { grid: newGrid(key), tally: { hits: new Map(), offsets: [] } };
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
            setView((v) => ({ ...v, hits, clicks: hits.map((_, k) => k), percent: inTimePercent(tally, i, beat, inTimeMs), fx: Math.abs(ms) <= inTimeMs ? 'heard' : 'listening', beat: v.beat + 1, at: i, last: i }));
          }, (i + 1) * SCRIPT_STEP_MS),
        ),
      ];
      return () => ids.forEach(clearTimeout);
    }

    const graph = liveClock();
    if (!graph) return;
    const log = record.start(() => ({ kind: picks ? 'picking' : 'strum-timing', targets: [], pool: [], capo: null, bpm: Math.round(60 / beat), settings: { inTimeMs } }), { key, epoch });
    let hold: ReturnType<typeof setTimeout> | undefined;
    const stop = runGrid(graph, audioInput, grid, { beat, bar: BAR, perClick: 1, plays: () => true }, {
      headphones: headphones() !== null,
      measured: measuredDelay,
      tick: (now, latency, click, quiet) => {
        // The last click whose strum, late but in time, would have been reported by now.
        const last = Math.floor((now - latency - grid.start - inTimeMs / 1000 - REPORT_SEC) / beat);
        const percent = inTimePercent(tally, last, beat, inTimeMs);
        // The beat dots follow the click as it's heard from the speaker, like the pattern's cursor.
        const heardAt = heardSince(graph, grid, now, latency);
        const at = heardAt < 0 ? -1 : Math.floor(heardAt / beat);
        setView((v) => (v.percent === percent && v.last === last && v.click === click && v.at === at && !quiet ? v : { ...v, percent, last, click, at, quietMs: v.quietMs + quiet }));
      },
      replace: (heard) => {
        tally.hits.clear();
        tally.offsets.length = 0;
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
        setView((v) => ({ ...v, ...byClick(tally), fx: Math.abs(ms) <= inTimeMs ? 'heard' : 'listening', beat: v.beat + 1 }));
        hold = setTimeout(() => setView((v) => ({ ...v, fx: 'listening' })), HOLD_MS);
      },
    });
    return () => {
      stop();
      log.mark('stop');
      clearTimeout(hold);
      setView((v) => (v.fx === 'listening' ? v : { ...v, fx: 'listening' }));
    };
  }, [key, running, clickOn, beat, epoch, inTimeMs, picks, setView, record]);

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
            setView((v) => ({ ...v, ...patternScore(tally, pattern, i, step), slot: (i + 1) % n, at: Math.floor((i + 1) / pattern.perClick), strums: current.strums }));
          }, (i + 1) * SCRIPT_STEP_MS),
        ),
      ];
      return () => ids.forEach(clearTimeout);
    }

    const graph = liveClock();
    if (!graph) return;
    const log = record.start(() => ({ kind: 'strum-pattern', targets: [], pool: [], capo: null, bpm, settings: { pattern: pattern.name, strokes: pattern.strokes.join(''), perClick: pattern.perClick } }), { key, epoch });
    const stop = runGrid(graph, audioInput, grid, { beat, bar, perClick: pattern.perClick, plays: (slot) => pattern.strokes[((slot % n) + n) % n] !== 'rest' }, {
      headphones: headphones() !== null,
      measured: measuredDelay,
      tick: (now, latency, click, quiet) => {
        // The cursor follows the click as it's heard from the speaker; scoring waits for that slot's strum to come back.
        const heardAt = heardSince(graph, grid, now, latency);
        const slot = heardAt < 0 ? -1 : Math.floor(heardAt / step) % n;
        const at = heardAt < 0 ? -1 : Math.floor(heardAt / beat);
        const score = patternScore(tally, pattern, Math.floor((now - latency - grid.start) / step) - 1, step);
        setView((v) =>
          v.slot === slot && v.at === at && v.click === click && v.percent === score.percent && v.quietUp === score.quietUp && !quiet && v.strums === current.strums
            ? v
            : { ...v, ...score, slot, at, click, strums: current.strums, quietMs: v.quietMs + quiet },
        );
      },
      replace: (heard) => {
        tally.hits.clear();
        tally.extras.clear();
        tally.offsets.length = 0;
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
