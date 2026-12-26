import { useEffect, useMemo, useRef, useState } from 'react';
import type { GuitarPitch } from '../app/guitarPitch';
import { audioInput, inputScript } from './browser';
import { ChordCounter, STALL_SEC, type Call } from './changes';
import type { Matching } from '../store/prefTypes';
import type { RepGrade } from '../store/reps';
import { useDrillRecord } from './drillRecord';
import type { Heard } from './heard';
import { micHearer } from './micHearer';
import { tipFor, type StringTip } from './nearStrum';
import { scriptedStrum } from './scriptedStrum';

/**
 * Chords every drill also listens for, beside its own: a strum of one of them is named for what it
 * is (the struck-through chip shows it) instead of being left for the nearest drill chord to claim.
 */
const ALSO = ['A', 'Am', 'C', 'D', 'Dm', 'E', 'Em', 'G'];

/** How long a verdict stays on the target before the drill asks for the next chord. */
const HOLD_MS = 700;
/** Long enough to read a string to fix. */
const TIP_MS = 2400;
/** No strum for this long and the drill says it can't hear you. */
const QUIET_MS = 6000;
/** Scripted strums (fixture mode) arrive this far apart unless the script says. */
const SCRIPT_STEP_MS = 120;

type LogRow = { ms: number; chord: string; ok: boolean };

export type ChordDrillView = {
  count: number;
  /** One grade per counted rep, in order; shown after the run, never during it. */
  grades: readonly RepGrade[];
  /** The chord on the glyph: the one just heard while its verdict holds, else the one asked for. */
  shown: string;
  /** Ring index of the chord asked for next (changes) or now (clean). */
  next: number;
  fx: 'listening' | 'heard' | 'wrong';
  heardAs?: string;
  /** Bumped on each verdict so its animation replays. */
  beat: number;
  /** Newest first: what was heard and whether it counted. */
  log: LogRow[];
  /** No strum heard for QUIET_MS. */
  quiet: boolean;
  /** Strums heard, no verdict for a while: the engine is still listening. */
  stalled: boolean;
  /** Time spent quiet so far, for withholding a run the mic could barely hear. */
  quietMs: number;
  tip?: StringTip;
};

const fresh = (c: ChordCounter): ChordDrillView => ({ count: 0, grades: [], shown: c.target, next: c.mode === 'clean' ? c.at : (c.at + 1) % c.ring.length, fx: 'listening', beat: 0, log: [], quiet: false, stalled: false, quietMs: 0 });

/**
 * A chord drill listening on the app's mic while `running`: counts with ChordCounter and says what
 * the screen shows. `epoch` starts a new run (Again); `step` is the shape asked for in a clean drill.
 */
export function useChordDrill(ring: readonly string[], { pitch, mode, matching = 'standard', running, epoch, step = 0, over = false }: { pitch: GuitarPitch; mode: 'changes' | 'clean'; matching?: Matching; running: boolean; epoch: number; step?: number; over?: boolean }): ChordDrillView {
  const key = `${ring.join(' ')}|${pitch.up}|${pitch.refHz}|${mode}|${matching}|${epoch}`;
  // A new key is a new run: a fresh counter, and a fresh hearer so a ring from before can't settle into it.
  const run = useMemo(() => {
    void key;
    return { counter: new ChordCounter(ring, mode, matching), hearer: micHearer([...ring, ...ALSO.filter((c) => !ring.includes(c))], pitch), meta: { key, ring, mode, matching, pitch, epoch } };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names every input
  }, [key]);
  const record = useDrillRecord(key, epoch, over);
  const stepNow = useRef(step);
  const started = useRef(0);
  const pausedAt = useRef(0);
  const [view, setView] = useState(() => fresh(run.counter));
  const [viewKey, setViewKey] = useState(key);
  if (viewKey !== key) {
    setViewKey(key);
    setView(fresh(run.counter));
  }

  useEffect(() => {
    started.current = pausedAt.current = 0;
  }, [run]);

  useEffect(() => {
    run.counter.ask(step);
    stepNow.current = step;
    record.log?.mark('step', step);
  }, [run, step, record]);

  useEffect(() => {
    if (!running) return;
    const { counter, hearer, meta } = run;
    const before = record.log;
    const log = record.start(() => ({ kind: 'chords', mode: meta.mode, targets: meta.ring, pool: hearer.names, capo: meta.pitch.up, settings: { a4: meta.pitch.refHz, matching: meta.matching, holdMs: HOLD_MS, quietMs: QUIET_MS, stallSec: STALL_SEC } }), meta);
    // The step effect ran before the recorder existed.
    if (log !== before) log.mark('step', stepNow.current);
    const now = () => performance.now();
    if (!started.current) started.current = now();
    // A log row's time is drill time: a pause moves the start on by its length.
    else if (pausedAt.current) started.current += now() - pausedAt.current;
    pausedAt.current = 0;
    // Paused time is neither quiet nor played: the quiet clock restarts on resume.
    let lastSound = now();
    let hold: ReturnType<typeof setTimeout> | undefined;
    let tipHold: ReturnType<typeof setTimeout> | undefined;

    /** The verdict is over: back to the chord asked for. */
    const listen = () => setView((v) => ({ ...v, shown: counter.target, fx: 'listening', heardAs: undefined }));
    const take = (heard: Heard[]) => {
      for (const h of heard) {
        const before = counter.target;
        const call: Call = counter.hear(h);
        log.strum(h, before, call);
        if (counter.mode === 'changes' && counter.target !== before) log.mark('target', counter.target);
        // A close strum ('almost') is the right chord with a string out of place: no wrong flash, just the string to fix.
        if (call === 'almost') {
          // Strict turned a partial strum down: only a string to mute is named, never clean or partial.
          const close = h.near ?? h.ringing;
          const tip = close && tipFor(close, 'almost');
          clearTimeout(hold);
          clearTimeout(tipHold);
          setView((v) => ({ ...v, shown: counter.target, fx: 'listening', heardAs: undefined, tip }));
          tipHold = setTimeout(() => setView((v) => ({ ...v, tip: undefined })), TIP_MS);
          continue;
        }
        // In a clean drill the right shape again, too soon to count, still answers a wrong one: its flash goes now.
        if (call === 'repeat' && counter.mode === 'clean') setView((v) => (v.fx === 'wrong' ? { ...v, shown: counter.target, fx: 'listening', heardAs: undefined } : v));
        if (call === 'ignored' || call === 'repeat') continue;
        const ok = call !== 'wrong';
        const chord = h.chord ?? (counter.forgave ? h.near?.chord : undefined) ?? '';
        if (call !== 'opened') {
          const row = { ms: now() - started.current, chord, ok };
          setView((v) => ({ ...v, log: [row, ...v.log] }));
        }
        const rang = counter.forgave ? h.near : ok && call !== 'opened' ? h.ringing : undefined;
        const tip = rang && tipFor(rang, 'counted');
        clearTimeout(hold);
        setView((v) => ({
          ...v,
          count: counter.count,
          grades: [...counter.grades],
          shown: ok ? chord : before,
          next: counter.mode === 'clean' ? counter.at : (counter.at + 1) % counter.ring.length,
          fx: ok ? 'heard' : 'wrong',
          heardAs: ok ? undefined : chord,
          beat: v.beat + 1,
          tip,
        }));
        // The verdict snaps back on its own clock so the next chord is asked for on time; a tip stays long enough to read.
        hold = setTimeout(listen, HOLD_MS);
        clearTimeout(tipHold);
        if (tip) tipHold = setTimeout(() => setView((v) => ({ ...v, tip: undefined })), TIP_MS);
      }
    };

    // Counted, not compared by onset: a new mic rate restarts the onset clock at 0.
    let heardStrikes = hearer.strikes;
    let lastTick = now();
    const tick = () => {
      const t = now();
      // Real elapsed time, not the interval's nominal step: a throttled tab ticks late.
      const step = t - lastTick;
      lastTick = t;
      if (hearer.strikes !== heardStrikes) {
        heardStrikes = hearer.strikes;
        lastSound = t;
      }
      const quiet = t - lastSound >= QUIET_MS;
      const stalled = counter.stalled(hearer.lastOnset, hearer.time);
      setView((v) => (v.quiet === quiet && v.stalled === stalled && !quiet ? v : { ...v, quiet, stalled, quietMs: v.quietMs + (quiet ? step : 0) }));
    };
    const ticker = setInterval(tick, 250);

    let stop: () => void;
    const script = inputScript?.strums;
    const every = inputScript?.strumEvery ?? SCRIPT_STEP_MS;
    if (script) {
      // Fixture mode: the strums arrive as the engine would settle them, on a short clock. Parsed up front, so a typo fails here, not inside a timer.
      // They start from 0 again after a pause, so the counter's last placement goes with the old clock.
      counter.newClock();
      const strums = script.map((chord, i) => scriptedStrum(i, chord));
      const ids = strums.map((h, i) =>
        setTimeout(() => {
          lastSound = now();
          take([h]);
        }, (i + 1) * every),
      );
      stop = () => ids.forEach(clearTimeout);
    } else {
      stop = audioInput.onBlock((block, rate) => {
        const { strikes, clock } = hearer;
        const heard = hearer.hear(block, rate);
        if (hearer.clock !== clock) counter.newClock();
        log.block(block, rate, hearer.takeLevel(), hearer.strikes !== strikes, heard.length > 0);
        for (const u of hearer.unsettled) log.strum(u, counter.target, 'unsettled');
        take(heard);
      });
    }
    return () => {
      pausedAt.current = now();
      // Strums still waiting on verdicts never settle now; the file keeps them as unsettled, not lost.
      for (const u of hearer.flush()) log.strum(u, counter.target, 'unsettled');
      log.mark('stop');
      stop();
      clearInterval(ticker);
      clearTimeout(hold);
      clearTimeout(tipHold);
      // A pause mid-verdict must not leave the chip or a tip frozen on screen until the next strum.
      setView((v) => (v.fx === 'listening' && !v.tip ? v : { ...v, shown: counter.target, fx: 'listening', heardAs: undefined, tip: undefined }));
    };
  }, [run, running, record]);

  // A clean drill's shape is the screen's to choose; between verdicts the glyph shows it.
  return mode === 'clean' && view.fx === 'listening' ? { ...view, shown: ring[step] ?? '', next: step } : view;
}
