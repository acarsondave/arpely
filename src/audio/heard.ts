/* What a chord listener says about one strum. */
import type { DetunedNote, StrumEvidence, StrumVerdict } from 'ear-engine';
import type { Near } from './nearStrum';

/**
 * One settled strum: when it began (stream seconds), the chord the engine accepted (null: none of the
 * candidates), and whether it was a struck strum or a ringing chord re-checked with no strike seen.
 */
export type Heard = {
  at: number;
  chord: string | null;
  source: 'strike' | 'sustain';
  /** How well the accepted chord rang; never set when none was accepted. */
  grade?: 'clean' | 'partial';
  /** How many of the accepted chord's strings rang; never set when none was accepted. */
  rang?: number;
  /**
   * How far the level rose at a strike: its attack over the loudest just before it. A swell in a chord still
   * ringing trips the onset detector too, near 1. Missing when nothing came before it to measure against.
   */
  rise?: number;
  /** The same from 250 Hz up, where a thump on the guitar's body hardly shows. */
  midRise?: number;
  /** No candidate accepted and one came close, a string out of place ('wrong-string' partial): the most confident. */
  near?: Near;
  /** The accepted chord rang over open strings its shape leaves out (D with the open A, or the low E), lowest first, as the tip names them. */
  ringing?: Omit<Near, 'toneOnly'>;
  /** Partial for those open strings alone: without them the strum is clean. */
  onlyRinging?: true;
  /** The accepted chord's third strings the engine measured out of tune (it still counts). */
  detuned?: DetunedNote[];
  /** For the diagnostics file: the strum's last evidence and every candidate's verdict, not only the winner's. */
  detail?: { ev: StrumEvidence; verdicts: (readonly [string, StrumVerdict])[] };
};
