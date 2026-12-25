import type { Task } from '../store/model';
import { DRILL_SHAPES } from '../store/chords';
import { CHORD_RESULTS } from './chordResults';
import { CHANGES, chordCase, ROTATION, TRAINER } from './drillFixtures';
import type { Fixture } from './fixtureDays';
import { known } from './known';

/** Live strums a second apart, so each verdict holds alone. */
const LIVE_EVERY = 1000;
/** Live states (TrainerLive, RotationLive): the strums heard so far. */
const CHORD_LIVE: Record<string, Record<string, string[]>> = {
  changes: { listening: ['G'], heard: ['G', 'C'], wrong: ['G', 'Am'] },
  rotation: { listening: ['D'], heard: ['D', 'A'], wrong: ['D', 'Am'] },
  trainer: { listening: ['G', 'G', 'G'], heard: ['G', 'G', 'G'], wrong: ['G', 'G', 'Am'], almost: ['G', 'G', '~G:5'], mute: ['G', 'G', '~G:3+'], open: ['G', 'G', '~G:3'], both: ['D', 'D', '~D:01+'] },
};

/** More shapes than the built-in plans use, long names among them: a custom routine can pick any number. */
const CROWDS: Record<string, string[]> = {
  four: ['G', 'Fmaj7', 'Em', 'C'],
  eight: ['G', 'D', 'Fmaj7', 'Em', 'Am', 'C', 'Dm', 'E'],
  all: Object.keys(DRILL_SHAPES),
};
/** Strums over a crowded block, evenly spaced, so the mic is never quiet. */
const CROWD_STRUMS = 50;

/** The whole block heard right: a trainer's shapes each in their own share of it, a rotation round and round. */
function crowded(now: Date, t: Task, chords: string[]): Fixture {
  const n = chords.length;
  // A trainer strum landing on the moment the shape changes would be judged by either one, so that strum is silent.
  const at = (i: number) => (t.drill === 'trainer' ? ((i + 1) * n) / CROWD_STRUMS : i % n);
  const strums = Array.from({ length: CROWD_STRUMS - 1 }, (_, i) => (t.drill === 'trainer' && Number.isInteger(at(i)) ? null : (chords[Math.floor(at(i))] ?? null)));
  return chordCase(now, { ...t, chords }, { strums, every: (t.seconds * 1000) / CROWD_STRUMS, history: true });
}

/** A chord drill in one of its result states. */
function chordResult(now: Date, t: Task, state: string): Fixture {
  const crowd = CROWDS[state];
  return crowd ? crowded(now, t, crowd) : chordCase(now, t, known(CHORD_RESULTS[t.drill] ?? {}, state));
}

/** The same drill part-way through. `both` needs D: two strings to mute takes a shape that leaves two silent. */
function chordLive(now: Date, t: Task, state: string): Fixture {
  const crowd = CROWDS[state];
  return crowd ? crowded(now, t, crowd) : chordCase(now, state === 'both' ? { ...t, title: 'D Chord Perfect', chords: ['D'] } : t, { strums: known(CHORD_LIVE[t.drill] ?? {}, state), every: LIVE_EVERY, history: true });
}

/** The chord drills' fixture cases, live and finished. */
export const CHORD_CASES: Record<string, (now: Date, state: string) => Fixture> = {
  'b1-omc-live': (now, s) => chordLive(now, CHANGES, s),
  'b1-omc-result': (now, s) => chordResult(now, CHANGES, s),
  'b1-rotation-live': (now, s) => chordLive(now, ROTATION, s),
  'b1-rotation-result': (now, s) => chordResult(now, ROTATION, s),
  'b1-trainer-live': (now, s) => chordLive(now, TRAINER, s),
  'b1-trainer-result': (now, s) => chordResult(now, TRAINER, s),
};
