import { useEffect, useState } from 'react';
import type { DrillLog } from './diagnostics';
import { useDrillRecord } from './drillRecord';
import type { HeardPitch } from './pitch';

/** Shorter than this is a pluck's attack or a stray reading, seconds. */
const LEAST_SEC = 0.1;

/** Folds the tuner's twenty readings a second into one row per note held, so an evening of tuning stays small. */
export class PitchRuns {
  private run: { from: number | null; to: number | null; start: number; end: number } | null = null;

  push(p: HeardPitch, log: Pick<DrillLog, 'event'> | null) {
    const { run } = this;
    const same = run && (p.midiFloat === null ? p.crowded && run.to === null : run.to !== null && Math.abs(p.midiFloat - run.to) < 0.5);
    if (same) {
      run.to = p.midiFloat;
      run.end = p.t;
      return;
    }
    this.flush(log);
    if (p.midiFloat !== null || p.crowded) this.run = { from: p.midiFloat, to: p.midiFloat, start: p.t, end: p.t };
  }

  flush(log: Pick<DrillLog, 'event'> | null) {
    const { run } = this;
    this.run = null;
    if (!run || run.end - run.start < LEAST_SEC) return;
    const cents = (m: number | null) => (m === null ? null : Math.round(m * 100) / 100);
    log?.event({ kind: 'pitch', from: cents(run.from), to: cents(run.to), ms: Math.round((run.end - run.start) * 1000) });
  }
}

/** Records the tuner or the tuning check while it listens: give `hear` every reading, and `mark` what the screen made of them. */
export function usePitchRecord(kind: 'tuner' | 'tuning-check', listening: boolean, settings: Record<string, unknown>) {
  const record = useDrillRecord(kind, 0, false);
  const [runs] = useState(() => new PitchRuns());
  const about = JSON.stringify(settings);
  useEffect(() => {
    if (!listening) return;
    const log = record.start(() => ({ kind, targets: [], pool: [], capo: null, settings: {} }), { key: kind, epoch: 0 });
    log.mark('tuning', about);
    return () => {
      runs.flush(log);
      log.mark('stop');
    };
  }, [listening, record, runs, kind, about]);
  // One object for the screen's life, so an effect may name it.
  const [out] = useState(() => ({
    hear: (p: HeardPitch) => runs.push(p, record.log),
    mark: (what: string, value?: string | number) => record.log?.mark(what, value),
  }));
  return out;
}
