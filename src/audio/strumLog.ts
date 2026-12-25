/** [chord, verdict, reason, confidence, latencyMs, checkpoint, missing midi, per-string status (o/w/m low to high)] */
type Candidate = [string, string, string, number, number, number, number[], string];
/** One settled strum in the diagnostics file (diagnosticsFile.ts explains each field to its reader). */
export type StrumRow = {
  /** Onset, stream seconds from the drill's first block. */
  t: number;
  /** Wall ms from the drill's start when it settled. */
  at: number;
  src: 'strike' | 'sustain';
  /** Chord the drill asked for when it settled, what it was heard as (null: no candidate accepted) and the drill's call. */
  target: string;
  heard: string | null;
  call: string;
  /** [windowMs, snrDb, noiseShare, residual, cut, weak, checkpoint] of the strum's last evidence. */
  ev: number[] | null;
  c: Candidate[];
  /** Close strum: [chord, out-of-place strings as [string, kind, midi], tone only]. Detuned: an accepted chord's [string, cents]. */
  near?: [string, [number, string, number][], boolean];
  /** How the accepted chord rang, and the open strings its shape leaves out that rang with it (0 = low E). */
  grade?: 'clean' | 'partial';
  ringing?: number[];
  detuned?: [number, number][];
  /** How far a strike's level rose over just before it; a swell in a ringing chord is near 1. */
  rise?: number;
  /** Folded rows: how many like this one came in a row, and the last one's onset. */
  n?: number; tEnd?: number;
};

/** Consecutive rows that add nothing but a count: a chord still ringing, or a strum of the chord just credited. */
export const folds = (prev: StrumRow, row: StrumRow) =>
  (row.src === 'sustain' || row.call === 'repeat') && prev.src === row.src && prev.call === row.call && prev.target === row.target && prev.heard === row.heard;
