/**
 * The diagnostics recorder: per strum every candidate's verdict and the drill's call, the drill's marks and a compact
 * level and noise-floor trace, enough to debug a drill without its audio (never recorded). It records in memory, O(1) per strum or
 * block, so it can't stall a drill; diagnosticsStore.ts saves it in the background and diagnosticsFile.ts builds the file.
 */
import type { Heard } from './chordHearer';
import { MAX_BYTES, saveSession, type StoredSession } from './diagnosticsStore';
import type { MicInfo } from './micInfo';
import { folds, type StrumRow } from './strumLog';

/** A session is a practice sitting: drills less than this apart. */
export const SESSION_GAP_MS = 2 * 60_000;
/** Frame trace hop, and how much of each drill's trace is kept (the newest). */
const HOP_SEC = 0.02;
export const TRACE_MIN = 5;
export const FRAME_CAP = Math.round((TRACE_MIN * 60) / HOP_SEC);
/** Values per frame: ms, rms, floor, onset, flags. Exported files carry it (frames.w); files from before the onset column have 4. */
export const FRAME_W = 5;
export const STRUM_CAP = 1500;
const MARK_CAP = 500;
/** A session is written at most this long after a change, at each drill's end and when the page hides. */
const SAVE_MS = 15_000;

type DrillKind = 'chords' | 'strum-timing' | 'picking' | 'strum-pattern' | 'playback' | 'chordtype' | 'nextchord' | 'scales' | 'spider' | 'finder' | 'riff' | 'ear' | 'tuner' | 'tuning-check' | 'count-in';
export type DrillSpec = {
  kind: DrillKind;
  mode?: 'changes' | 'clean';
  targets: readonly string[];
  /** Every chord the drill listens for (targets plus the chords it names but doesn't count). */
  pool: readonly string[];
  capo: number | null;
  bpm?: number;
  /** Again count: a drill restarted with Again has epoch > 0. */
  epoch: number;
  mic: MicInfo | null;
  /** The drill's own constants (hold, quiet and stall times; a pattern's strokes). */
  settings: Record<string, unknown>;
};
/** A note the riff drill heard. diagnosticsLegend.ts explains every field to the file's reader. */
export type NoteCall = { kind: 'note'; midi: number; call: 'right' | 'wrong' | 'ignored' | 'count-in' | 'unplaced'; pos?: number; slot?: number; offMs?: number };
type DrillEventIn =
  | { kind: 'timing'; bpm: number; offsetMs: number; scoredMs: number | null }
  | { kind: 'slot'; slot: number; stroke: string; offsetMs: number }
  | { kind: 'rescored'; strums: number }
  | NoteCall
  | { kind: 'pass'; n: number; speed: number; marks: string; whole: boolean }
  | { kind: 'held'; midi: number; ms: number; voice: number; low: number; by: string; as: 'string' | 'voice' | 'neither' }
  | { kind: 'pitch'; from: number | null; to: number | null; ms: number }
  | { kind: 'played'; midi: number; pos: number | null };
type DrillEvent = DrillEventIn & { at: number };
type Mark = [number, string, (string | number | MicInfo | null)?];

const r = (x: number, places: number) => Math.round(x * 10 ** places) / 10 ** places;
const db = (x: number) => (x > 0 ? Math.max(-120, 20 * Math.log10(x)) : -120);

/** The newest `cap` rows, older ones counted. Evicted rows are cut off in batches, so a push is O(1) amortised. */
class Capped<T> {
  private rows: T[] = [];
  private head = 0;
  private readonly cap: number;
  /** How many items a row stands for: a folded strum row is several strums. */
  private readonly weight: (row: T) => number;
  dropped = 0;

  constructor(cap: number, weight: (row: T) => number = () => 1) {
    this.cap = cap;
    this.weight = weight;
  }

  get length() {
    return this.rows.length - this.head;
  }

  get last(): T | undefined {
    return this.length ? this.rows[this.rows.length - 1] : undefined;
  }

  push(row: T) {
    this.rows.push(row);
    if (this.length <= this.cap) return;
    this.dropped += this.weight(this.rows[this.head] as T);
    this.head++;
    if (this.head >= this.cap) {
      this.rows = this.rows.slice(this.head);
      this.head = 0;
    }
  }

  clear() {
    this.dropped += this.sum(this.weight);
    this.rows = [];
    this.head = 0;
  }

  list(): T[] {
    return this.rows.slice(this.head);
  }

  sum(f: (row: T) => number) {
    let n = 0;
    for (let i = this.head; i < this.rows.length; i++) n += f(this.rows[i] as T);
    return n;
  }
}

class Drill {
  readonly spec: DrillSpec;
  readonly start = Date.now();
  end: number | null = null;
  readonly marks = new Capped<Mark>(MARK_CAP);
  readonly strums = new Capped<StrumRow>(STRUM_CAP, (s) => s.n ?? 1);
  readonly events = new Capped<DrillEvent>(STRUM_CAP);
  // Frames: [ms, rms dB*10, floor dB*10, onset %, flags] in a ring of FRAME_CAP. Released by shed().
  private ring: Float32Array | null;
  private frames = 0;
  private shedFrames = 0;
  private acc = { n: 0, sq: 0, peak: 0, onset: 0, samples: 0, flags: 0 };
  /** An ended drill's record never changes, so saves reuse it instead of rebuilding its trace. */
  private sealed: ReturnType<Drill['build']> | null = null;

  constructor(spec: DrillSpec) {
    this.spec = spec;
    // Only a chord drill hands its sound blocks over.
    this.ring = spec.kind === 'chords' ? new Float32Array(FRAME_CAP * FRAME_W) : null;
  }

  get bytes() {
    return 600 + this.kept * 30 + this.strums.sum((s) => 150 + s.c.length * 60) + this.marks.sum(([, , value]) => 24 + String(value ?? '').length) + this.events.length * 100;
  }

  private get kept() {
    return this.ring ? Math.min(this.frames, FRAME_CAP) : 0;
  }

  /** Frees this drill's trace, then its strums, so a long sitting stays inside the session budget. */
  shed(): 'frames' | 'strums' | null {
    this.sealed = null;
    if (this.ring) {
      this.shedFrames = this.frames;
      this.ring = null;
      return 'frames';
    }
    if (this.strums.length) {
      this.strums.clear();
      return 'strums';
    }
    return null;
  }

  frame(block: ArrayLike<number>, rate: number, level: Level, flags: number) {
    const ring = this.ring;
    if (!ring) {
      // Trace already shed: keep counting what it would have held, so dropped stays honest.
      this.shedFrames += block.length / (rate * HOP_SEC);
      return;
    }
    const a = this.acc;
    for (let i = 0; i < block.length; i++) {
      const x = block[i] ?? 0;
      a.sq += x * x;
      if (Math.abs(x) > a.peak) a.peak = Math.abs(x);
    }
    a.n += block.length;
    // The hop keeps its strongest onset reading: a strike the detector nearly took shows as one high frame.
    if (level.onset > a.onset) a.onset = level.onset;
    a.flags |= flags;
    if (a.n < HOP_SEC * rate) return;
    a.samples += a.n;
    if (a.peak >= 0.99) a.flags |= FLAG.clipped;
    // Direct writes, no per-frame allocation: this runs on every audio block.
    const at = (this.frames % FRAME_CAP) * FRAME_W;
    ring[at] = Math.round((a.samples / rate) * 1000);
    ring[at + 1] = Math.round(db(Math.sqrt(a.sq / a.n)) * 10);
    ring[at + 2] = Math.round(db(level.floor) * 10);
    ring[at + 3] = Math.round(a.onset * 100);
    ring[at + 4] = a.flags;
    this.frames++;
    a.n = a.sq = a.peak = a.onset = a.flags = 0;
  }

  /** The kept frames, oldest first, flattened. */
  private trace(): number[] {
    const ring = this.ring;
    const kept = this.kept;
    const first = this.frames - kept;
    const out: number[] = [];
    for (let k = 0; ring && k < kept; k++) {
      const at = ((first + k) % FRAME_CAP) * FRAME_W;
      for (let j = 0; j < FRAME_W; j++) out.push(ring[at + j] ?? 0);
    }
    return out;
  }

  private build() {
    const data = this.trace();
    const dropped = Math.round((this.ring ? this.frames : this.shedFrames) - data.length / FRAME_W);
    return {
      ...this.spec,
      start: this.start,
      end: this.end,
      marks: this.marks.list(),
      marksDropped: this.marks.dropped,
      strums: this.strums.list(),
      strumsDropped: this.strums.dropped,
      events: this.events.list(),
      eventsDropped: this.events.dropped,
      frames: { hopMs: HOP_SEC * 1000, w: FRAME_W, dropped, data },
    };
  }

  record() {
    if (this.end === null) return this.build();
    return (this.sealed ??= this.build());
  }
}

const FLAG = { strike: 1, settled: 2, clipped: 4 } as const;

/** The listener's noise floor (RMS) after a block, and its highest onset flux since the last read over the threshold a strike must beat (1 = on it). */
export type Level = { floor: number; onset: number };

/** One drill's recorder. Every method is cheap and never throws into the drill. */
export type DrillLog = {
  mark(kind: string, value?: string | number): void;
  /** The mic now in use; marked only when it differs from the last one recorded. */
  mic(info: MicInfo | null): void;
  /** One settled strum, the chord the drill asked for when it came, and the drill's call on it. */
  strum(h: Heard, target: string, call: string): void;
  event(e: DrillEventIn): void;
  /** One input block, the listener's levels for it and whether a new strike or settled strum came with it. */
  block(block: ArrayLike<number>, rate: number, level: Level, strike: boolean, settled: boolean): void;
  /** Why it ended: finish (the result screen), again, new (another ring or tempo) or leave. */
  end(why: string): void;
};

type Session = { id: number; drills: Drill[]; last: number; end: number | null; truncated: Set<string>; exported?: { last: number; at: number } };
let current: Session | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let warned = false;

/** A mic as compared for a switch: latency left out, since a browser can report it drifting on the same mic. */
const micKey = (info: MicInfo | null) => JSON.stringify(info && { ...info, settings: { ...info.settings, latency: undefined } });

const bytesOf = (s: Session) => s.drills.reduce((b, d) => b + d.bytes, 200);

/** Keeps one sitting inside MAX_BYTES, shedding its oldest drills' traces, then their strums; the live drill last. */
function budget(s: Session) {
  for (const d of s.drills) {
    if (bytesOf(s) <= MAX_BYTES) return;
    let what = d.shed();
    while (what) {
      s.truncated.add(what);
      if (bytesOf(s) <= MAX_BYTES) return;
      what = d.shed();
    }
  }
}

function snapshot(s: Session): StoredSession {
  budget(s);
  const { exported } = s;
  return { id: s.id, start: s.id, end: s.end, last: s.last, bytes: bytesOf(s), drills: s.drills.map((d) => d.record()), ...(s.truncated.size ? { truncated: [...s.truncated] } : {}), ...(exported?.last === s.last && { exported: exported.at }) };
}

/** A saved file holds this visit's sitting up to `last`. Practising on makes the whole of it new again. */
export function sittingExported(id: number, last: number, at: number) {
  if (current?.id === id) current.exported = { last, at };
}

function write(snap: StoredSession) {
  return saveSession(snap).catch((err: unknown) => {
    // Storage full or blocked loses diagnostics, never the drill. Said once, not on every save.
    if (!warned) console.warn('Diagnostics not saved', err);
    warned = true;
  });
}

function save() {
  clearTimeout(timer);
  timer = undefined;
  return current ? write(snapshot(current)) : Promise.resolve();
}

/** This visit's sitting for the file: written to storage first, and the same snapshot handed back. */
export async function liveSession(): Promise<StoredSession | null> {
  clearTimeout(timer);
  timer = undefined;
  if (!current) return null;
  const snap = snapshot(current);
  await write(snap);
  return snap;
}

const touch = (s: Session) => {
  s.last = Date.now();
  timer ??= setTimeout(() => void save(), SAVE_MS);
};

export function beginDrill(spec: DrillSpec): DrillLog {
  const now = Date.now();
  if (current && now - current.last > SESSION_GAP_MS) {
    current.end = current.last;
    void save();
    current = null;
  }
  const s = (current ??= { id: now, drills: [], last: now, end: null, truncated: new Set() });
  const d = new Drill(spec);
  s.drills.push(d);
  touch(s);
  let blocks = 0;
  let mic = micKey(spec.mic);
  // A recorder kept past end() by a closing effect records nothing more.
  const open = () => d.end === null;
  const mark = (row: Mark) => {
    d.marks.push(row);
    touch(s);
  };
  return {
    mark(kind, value) {
      if (open()) mark(value === undefined ? [Date.now() - d.start, kind] : [Date.now() - d.start, kind, value]);
    },
    mic(info) {
      const now = micKey(info);
      if (!open() || now === mic) return;
      mic = now;
      mark([Date.now() - d.start, 'mic', info]);
    },
    strum(h, target, call) {
      if (!open()) return;
      const ev = h.detail?.ev;
      const row: StrumRow = {
        t: r(h.at, 3),
        at: Date.now() - d.start,
        src: h.source,
        target,
        heard: h.chord,
        call,
        ev: ev ? [r(ev.windowSec * 1000, 0), r(ev.snrDb, 1), r(ev.noiseShare, 3), r(ev.residual, 3), +ev.cut, +ev.weak, ev.checkpoint] : null,
        c: (h.detail?.verdicts ?? []).map(([name, v]) => [name, v.verdict, v.reason, r(v.confidence, 3), r(v.latencySec * 1000, 0), v.checkpoint, v.missing, v.strings.map((x) => x.status[0]).join('')]),
      };
      Object.assign(row, h.grade && { grade: h.grade }, h.near && { near: [h.near.chord, h.near.suspects.map((x) => [x.string, x.kind, x.midi]), h.near.toneOnly] }, h.ringing && { ringing: h.ringing.suspects.map((x) => x.string) }, h.detuned && { detuned: h.detuned.map((x) => [x.string, r(x.cents, 0)]) }, h.rise !== undefined && { rise: r(h.rise, 3) });
      const prev = d.strums.last;
      // A long ring or a run of repeats would otherwise push the strikes out of the window.
      if (prev && folds(prev, row)) {
        prev.n = (prev.n ?? 1) + 1;
        prev.tEnd = row.t;
      } else d.strums.push(row);
      touch(s);
    },
    event(e) {
      if (!open()) return;
      d.events.push({ ...e, at: Date.now() - d.start });
      touch(s);
    },
    block(block, rate, level, struck, settled) {
      if (!open()) return;
      d.frame(block, rate, level, (struck ? FLAG.strike : 0) | (settled ? FLAG.settled : 0));
      // Blocks alone don't re-arm the save: a strum or mark always comes with real activity.
      if (++blocks % 64 === 0) s.last = Date.now();
    },
    end(why) {
      if (!open()) return;
      d.marks.push([Date.now() - d.start, 'end', why]);
      d.end = Date.now();
      s.last = d.end;
      clearTimeout(timer);
      timer = setTimeout(() => void save(), 0);
    },
  };
}

// pagehide alone misses an installed iOS app swiped away; hidden comes first there.
if (typeof document !== 'undefined') {
  const flush = () => void save();
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  try {
    localStorage.removeItem('arpely.detectionLog'); // the detection log this replaced kept up to 400 rows here
  } catch {
    // Storage blocked: there was nothing kept to clear.
  }
}
