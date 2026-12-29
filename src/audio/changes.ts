import type { Heard } from './chordHearer';
import type { Near } from './nearStrum';
import { CloseRun } from './closeRun';
import { isPlayed } from './played';
import { MIN_PLACEMENT_SEC, MIN_RISE } from './placement';
import { Thumps } from './thumped';
import type { RepGrade } from '../store/reps';
import type { Matching } from '../store/prefTypes';

/** What one settled strum did to the drill. almost: the chord asked for with a string out of place, not counted. */
export type Call = 'opened' | 'changed' | 'clean' | 'wrong' | 'repeat' | 'ignored' | 'almost';

/** Strums heard with no verdict for this long and the drill says it is still listening (7 Dec: 75 onsets, 0 verdicts). */
export const STALL_SEC = 3;

/**
 * Counts a chord drill from the engine's verdicts, one settled strum at a time.
 *
 * changes: the ring is the pair (One Minute Changes) or the rotation in order. All of it is listened for from the first strum, so
 * the opening can be any of them; after that a change counts when a struck accept of the next chord follows. The chord just credited
 * again counts nothing, and any other, or one out of turn, is wrong. clean: every struck accept of the target counts once while it
 * rings (MIN_RISE, MIN_PLACEMENT_SEC). In both, a chord that can't have been played (played.ts) is neither counted nor wrong.
 *
 * The opening is always a struck strum: a chord left ringing from before the start or an Again is re-checked as a sustain verdict and
 * must not count. After that a sustain accept may credit a change, since it is how a strum the onset detector missed gets heard (most of
 * the 7 Dec G/D changes), but never after a strum heard as another chord or as none: that is its decayed ring (a Dm strum's passes as D
 * once its F fades), unless only its thump spoiled it (thumped.ts). A sustain never counts as wrong, and never counts in a clean drill.
 *
 * A strike of the chord asked for with a string out of place counts nothing ('almost'), with one exception: an extra open string
 * that only adds a chord tone (Dm with the open A) is a muting habit, not a wrong chord, so the FORGIVE_ON-th such strike in a row
 * with the same string counts. Never the first: the engine accepts that one itself when it measures the string as open, and
 * otherwise a fretted wrong note there (Fmaj7 for Am) looks the same.
 *
 * Matching says which grades of the right chord count. standard: clean and partial. strict: clean only, a partial one is 'almost' and a
 * run of close strikes never counts. Nothing is looser: the strums standard misses have mostly lost the note that tells the chord from
 * its neighbour (E without its G#), so a looser rule only lets wrong chords in.
 */
export class ChordCounter {
  readonly ring: readonly string[];
  readonly mode: 'changes' | 'clean';
  readonly matching: Matching;
  /** One grade per counted rep, in the order played. */
  readonly grades: RepGrade[] = [];
  /** Ring index of the chord the drill is on: the last credited (changes) or the one asked for (clean). -1 before a changes opening. */
  at: number;
  private answered = -Infinity;
  /** When the last clean placement was struck. */
  private placed = -Infinity;
  /** A strum was turned down and none taken since, so the ring sounding now is not a chord to credit. */
  private rejected = false;
  private unansweredSince: number | null = null;
  private readonly close = new CloseRun();
  private readonly thumps = new Thumps();
  /** The last hear() counted a strike that came close (FORGIVE_ON in a row). */
  forgave = false;

  constructor(ring: readonly string[], mode: 'changes' | 'clean' = 'changes', matching: Matching = 'standard') {
    this.ring = ring;
    this.matching = matching;
    this.mode = mode;
    this.at = mode === 'clean' ? 0 : -1;
  }

  get count(): number {
    return this.grades.length;
  }

  /** Moves a clean drill to the shape at ring index `i`. */
  ask(i: number) {
    if (this.mode === 'clean' && i !== this.at) this.move(i);
  }

  /** The chord asked for now. */
  get target(): string {
    return this.ring[this.mode === 'clean' ? this.at : this.nextAt] ?? '';
  }

  /** Ring index of the chord a changes drill waits for next. */
  private get nextAt() {
    return (this.at + 1) % this.ring.length;
  }

  /** The drill moves to ring index `i`: close strikes on the old target are not a run on the new one, and a new shape is a new placement. */
  private move(i: number) {
    if (this.ring[i] !== this.ring[this.at]) this.placed = -Infinity;
    this.at = i;
    this.close.clear();
  }

  /**
   * Where `chord` sits in a changes drill's ring: the next chord, the one just credited, or a ring chord out of turn. Compared by
   * position, not by first index, so a ring that repeats a chord (G C G D) steps onto the right G.
   */
  private place(chord: string): 'next' | 'repeat' | 'out' | 'none' {
    if (!this.ring.includes(chord)) return 'none';
    if (this.at < 0) return 'next';
    // A one-chord ring has no change to make: its chord again is a repeat, as before.
    if (this.ring.length > 1 && this.ring[this.nextAt] === chord) return 'next';
    return this.ring[this.at] === chord ? 'repeat' : 'out';
  }

  /** The mic's stream clock restarted at 0 (a new rate): times kept on the old one would hold off the stall wait and the close run. */
  newClock() {
    this.answered = this.placed = -Infinity;
    this.unansweredSince = null;
    this.close.clear();
  }

  hear(h: Heard): Call {
    this.answered = Math.max(this.answered, h.at);
    this.unansweredSince = null;
    this.forgave = false;
    const thumped = this.thumps.hear(h, this.ring[this.at], this.target);
    if (h.chord !== null && !isPlayed(h)) {
      // Its ring may still name the next chord, unless this strum or an earlier one was heard as another chord, or was too rough for strict.
      const where = this.place(h.chord);
      if (h.source === 'strike') this.rejected ||= where === 'next' ? this.tooRough(h.grade ?? 'clean') : where !== 'repeat';
      return 'ignored';
    }
    if (thumped) this.rejected = false;
    if (h.source === 'sustain') return this.sustain(h.chord, h.grade ?? 'clean');
    // Before the chord is looked at: a swell names whatever the ring sounds like by then, so it is neither right nor wrong.
    // On strict the ring of a partial strum it turned down can swell and grade clean, so there it holds for changes too.
    if ((this.mode === 'clean' || (this.matching === 'strict' && this.rejected)) && h.rise !== undefined && h.rise < MIN_RISE) return 'ignored';
    const call = h.chord !== null ? this.strike(h.chord, h.at, h.grade ?? 'clean') : h.near ? this.near(h.near, h.at) : 'ignored';
    // Any other verdict breaks the run of close strikes; a strum heard as nothing, or the chord just credited, doesn't.
    if (call !== 'almost' && call !== 'ignored' && call !== 'repeat') this.close.clear();
    this.rejected = call === 'wrong' || call === 'ignored' || call === 'almost';
    return call;
  }

  private near(n: Near, at: number): Call {
    if (this.mode === 'clean' && n.chord !== this.target) return 'ignored';
    const where = this.mode === 'changes' ? this.place(n.chord) : 'next';
    if (where === 'repeat') return 'repeat';
    // Close to a chord the drill isn't waiting for yet: not a change, and not a wrong chord either.
    if (where !== 'next') return 'ignored';
    // In a clean drill quick strikes are one placement, not more tries at the shape, and so are those just after a count.
    if (this.mode === 'clean' && at - this.placed < MIN_PLACEMENT_SEC) return 'almost';
    if (!this.close.add(n, at, this.mode === 'clean' ? MIN_PLACEMENT_SEC : 0) || this.matching === 'strict') return 'almost';
    const call = this.strike(n.chord, at, 'partial');
    this.close.clear();
    this.forgave = true;
    return call;
  }

  private sustain(chord: string | null, grade: RepGrade): Call {
    if (this.mode === 'clean' || this.at < 0 || this.rejected || chord === null || this.place(chord) !== 'next' || this.tooRough(grade)) return 'ignored';
    this.move(this.nextAt);
    this.grades.push(grade);
    return 'changed';
  }

  private tooRough(grade: RepGrade): boolean {
    return this.matching === 'strict' && grade === 'partial';
  }

  private strike(chord: string, at: number, grade: RepGrade): Call {
    if (this.mode === 'clean') {
      if (chord !== this.target) return 'wrong';
      if (at - this.placed < MIN_PLACEMENT_SEC) return 'repeat';
      if (this.tooRough(grade)) return 'almost';
      this.placed = at;
      this.grades.push(grade);
      return 'clean';
    }
    const where = this.place(chord);
    if (where === 'none' || where === 'out') return 'wrong';
    if (where === 'repeat') return 'repeat';
    if (this.at < 0) {
      // A chord the ring repeats opens on its first slot (G C G D opens on the first G), as it always has.
      this.move(this.ring.indexOf(chord));
      return 'opened';
    }
    if (this.tooRough(grade)) return 'almost';
    this.move(this.nextAt);
    this.grades.push(grade);
    return 'changed';
  }

  /** A strum's onset was heard by stream time `now`. True once one has gone unanswered for STALL_SEC; each verdict re-arms it. */
  stalled(lastOnset: number, now: number): boolean {
    if (lastOnset > this.answered && this.unansweredSince === null) this.unansweredSince = lastOnset;
    return this.unansweredSince !== null && now - this.unansweredSince >= STALL_SEC;
  }
}
