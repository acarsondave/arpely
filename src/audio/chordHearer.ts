import { STRING_MODEL, StringVeto, StrumDecider, StrumListener, targetFromName, type ChordTarget, type StrumEvidence, type StrumVerdict, type SuspectString } from 'ear-engine';
import { accepted } from './accepted';
import type { Level } from './diagnostics';
import type { Heard } from './heard';
import { HeldRing } from './heldRing';
import type { Lows } from './lows';
import { tonesOnly, type Near } from './nearStrum';
import { RIVALS, rival } from './rivals';
import { REF_DEFAULT } from './tunings';

export type { Heard } from './heard';

/** How long a settled onset is remembered: longer than any strum's run of windows. */
const SETTLED_SEC = 10;

/** A strum whose verdicts are still coming in, keyed by its onset. */
type Open = { deciders: StrumDecider[]; verdicts: (StrumVerdict | null)[]; sustain: boolean; ev: StrumEvidence };

/**
 * Names which of a set of chords was strummed. ear-engine's strum listener finds each strum and its
 * verifier judges it against every candidate's open shape; a strum counts as the chord the engine
 * accepts with the most confidence, and as nothing when it accepts none.
 */
export class ChordHearer {
  /** Every chord listened for: the drill's ring and the ones named but not counted. */
  readonly names: readonly string[];
  // Shapes are worked out once; a decider holds one strum's evidence and has no reset, so each strum gets fresh ones.
  private readonly targets: readonly ChordTarget[];
  private readonly pool: ChordTarget[];
  /** Checks each string of a candidate's shape (wrong fret, unwanted open string) before it counts; one per rate. */
  private veto: StringVeto | null = null;
  private listener: StrumListener | null = null;
  private rate = 0;
  private readonly lowsOf: () => Lows;
  private readonly scale: number;
  private startedFrom: Lows | null = null;
  private readonly open = new Map<number, Open>();
  private readonly held = new HeldRing();
  /** Onsets already reported, kept SETTLED_SEC past the newest. */
  private readonly settled = new Set<number>();
  private samples = 0;
  /** Onset of the newest struck strum seen on the current clock, settled or not (stream seconds); -Infinity before the first. */
  lastOnset = -Infinity;
  /** Struck strums seen so far, across clocks: a new one shows as a change even when a new clock gives it a smaller onset. */
  strikes = 0;
  /** Bumped when a new mic rate restarts the stream clock, so anything kept on the old clock can be dropped. */
  clock = 0;
  /** What the last hear() dropped for the diagnostics file: strums without a verdict for every candidate, and ringing chords misread from a new strum's start. */
  unsettled: Heard[] = [];

  /**
   * `lowsOf` says what is known of the microphone, asked at every block; left out, this starts from nothing. ear-engine allows about
   * 40 cents either way of A4 = 440, so a guitar tuned to another A4 (`refHz`) is heard at the rate that brings it back there.
   */
  constructor(names: readonly string[], capo = 0, lowsOf = (): Lows => ({ db: 0 }), refHz = REF_DEFAULT) {
    [this.names, this.lowsOf, this.scale] = [names, lowsOf, REF_DEFAULT / refHz];
    this.targets = names.map((n) => targetFromName(n, { capo }));
    this.pool = [...new Set([...names, ...RIVALS])].map((n) => rival(n, capo));
  }

  /** Feeds one input block; returns every strum that settled with it, heard as a candidate or not. */
  hear(block: ArrayLike<number>, micRate: number): Heard[] {
    const sampleRate = micRate * this.scale;
    this.unsettled = [];
    const lows = this.lowsOf();
    if (!this.listener || this.rate !== sampleRate) {
      // A new mic rate starts a new listener and clock; strums still open on the old one never settle.
      this.unsettled = this.flush();
      if (this.listener) this.clock++;
      this.lastOnset = -Infinity;
      this.listener = new StrumListener({ sampleRate, lowCutDb: lows.db });
      this.startedFrom = lows;
      this.veto = new StringVeto(this.listener.fsInt, STRING_MODEL);
      this.rate = sampleRate;
      this.settled.clear();
      this.samples = 0;
    }
    this.samples += block.length;
    const settled = this.listener.push(block).flatMap((ev) => this.take(ev));
    // After a change of microphone this still holds the old one's cut, which belongs to neither.
    if (lows === this.startedFrom) lows.db = this.listener.lowCutDb;
    const { heard, misread } = this.held.pass(settled, [...this.open].flatMap(([at, o]) => (o.sustain ? [] : [at])), this.time);
    this.unsettled.push(...misread);
    return heard;
  }

  /**
   * Drops every strum still waiting on verdicts and returns them as unsettled, for the diagnostics file: on
   * a rate change, and when the drill pauses or ends. A late window for one is ignored, so none reports twice.
   */
  flush(before = Infinity): Heard[] {
    const dropped: Heard[] = [];
    for (const [onset, o] of this.open) {
      if (onset >= before) continue;
      this.open.delete(onset);
      this.settled.add(onset);
      const verdicts = o.verdicts.flatMap((v, i) => (v && this.names[i] ? [[this.names[i], v] as const] : []));
      dropped.push({ at: onset, chord: null, source: o.sustain ? 'sustain' : 'strike', detail: { ev: o.ev, verdicts } });
    }
    if (before === Infinity) dropped.unshift(...this.held.release());
    return dropped;
  }

  /** The listener's levels for the diagnostics trace: noise floor (RMS) and the highest onset flux over its threshold (1 = on it) since the last call. */
  takeLevel(): Level {
    const o = this.listener?.takeOnsetPeak();
    return { floor: this.listener?.noiseFloor ?? 0, onset: o && o.threshold > 0 ? o.flux / o.threshold : 0 };
  }

  /** Stream seconds fed so far, on the clock the onsets use. */
  get time() {
    return this.rate ? this.samples / this.rate : 0;
  }

  private take(ev: StrumEvidence): Heard[] {
    const listener = this.listener;
    if (!listener) return [];
    // The listener keeps sending a strum's later windows after it settled early; it was already reported once.
    if (this.settled.has(ev.onsetTime)) return [];
    let strum = this.open.get(ev.onsetTime);
    if (!strum) {
      // A newer onset means every older strum has had its last window; drop any that never settled.
      this.unsettled.push(...this.flush(ev.onsetTime));
      strum = {
        deciders: this.targets.map((t) => new StrumDecider(t, { pool: this.pool }, this.veto)),
        verdicts: this.names.map(() => null),
        sustain: !!ev.sustain,
        ev,
      };
      if (!ev.sustain) {
        this.lastOnset = Math.max(this.lastOnset, ev.onsetTime);
        this.strikes++;
      }
      this.open.set(ev.onsetTime, strum);
    }
    const s = strum;
    s.ev = ev;
    s.verdicts = s.verdicts.map((v, i) => v ?? s.deciders[i]?.add(ev) ?? null);
    // A window cut short by the next strum, or the last checkpoint, is all the evidence this strum gets.
    const last = ev.cut || ev.checkpoint >= listener.checkpointCount - 1;
    if (!last && s.verdicts.some((v) => v === null)) return [];
    this.open.delete(ev.onsetTime);
    for (const t of this.settled) if (t < ev.onsetTime - SETTLED_SEC) this.settled.delete(t);
    this.settled.add(ev.onsetTime);
    let best: { name: string; v: StrumVerdict } | null = null;
    let near: { i: number; v: StrumVerdict } | null = null;
    const verdicts: (readonly [string, StrumVerdict])[] = [];
    for (const [i, d] of s.deciders.entries()) {
      const v = s.verdicts[i] ?? d.finish();
      const name = this.names[i];
      if (!name) continue;
      verdicts.push([name, v]);
      if (v.verdict === 'accept' && (!best || v.confidence > best.v.confidence)) best = { name, v };
      if (v.reason === 'wrong-string' && v.suspectStrings?.length && (!near || v.confidence > near.v.confidence)) near = { i, v };
    }
    const heard: Heard = { at: ev.onsetTime, chord: best?.name ?? null, source: s.sustain ? 'sustain' : 'strike', detail: { ev, verdicts } };
    if (best) Object.assign(heard, accepted(best.name, best.v));
    if (ev.rise !== undefined) heard.rise = ev.rise;
    if (ev.midRise !== undefined) heard.midRise = ev.midRise;
    if (!best && near) heard.near = this.near(near.i, near.v.suspectStrings ?? []);
    return [heard];
  }

  /**
   * Every suspect an extra open string sounding a tone of the chord (D or Dm with the open A, C over the
   * open low E) is a hygiene fault, not a wrong chord. The engine accepts it when it measures that string as
   * open, and gives the note when it measures it fretted. With neither, only a repeat counts.
   */
  private near(i: number, suspects: SuspectString[]): Near {
    const t = this.targets[i];
    return { chord: this.names[i] ?? '', suspects, toneOnly: !!t && tonesOnly(t.pcs, suspects) };
  }
}
