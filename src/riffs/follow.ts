import type { Note, Riff } from './model';

/*
 * The note follower and the speed ramp, as pure state so the drill screen stays a view.
 * Matching is by pitch: the mic hears a note, not the string it was played on, so the same pitch in
 * another position passes. It names one note at a
 * time, so a beat with two or more pitches can't be checked and is left out of the score.
 */

/** Standard tuning, MIDI of each open string in tab order (0 = high e). */
const OPEN = [64, 59, 55, 50, 45, 40] as const;
export function midiOf(n: { s: number; f: number }) {
  const open = OPEN[n.s];
  if (open === undefined) throw new RangeError(`String ${n.s} isn't on a six-string guitar`);
  return open + n.f;
}

/** The ramp: start at 60%, +5% after two clean passes, never past 100%, never down. */
export const RAMP = { start: 60, step: 5, max: 100, cleanToStep: 2 } as const;

export type Step = { t: number; notes: { idx: number; midi: number }[] };

/** The slots whose notes can't be checked: two or more pitches at once. */
export function unscored(riff: Pick<Riff, 'notes'>): Set<number> {
  const first = new Map<number, number>();
  const many = new Set<number>();
  for (const n of riff.notes) {
    const midi = midiOf(n);
    if ((first.get(n.t) ?? midi) !== midi) many.add(n.t);
    else first.set(n.t, midi);
  }
  return many;
}

/** The riff as steps in time order, one per slot that can be checked, so each wants one pitch. `span` = [from, to) in slots keeps a looped bar's; note indices stay the riff's own. */
export function stepsOf(riff: Pick<Riff, 'notes'>, span?: readonly [number, number]): Step[] {
  const by = new Map<number, Step>();
  const skip = unscored(riff);
  riff.notes.forEach((n: Note, idx) => {
    if (skip.has(n.t) || (span && (n.t < span[0] || n.t >= span[1]))) return;
    const step = by.get(n.t) ?? { t: n.t, notes: [] };
    step.notes.push({ idx, midi: midiOf(n) });
    by.set(n.t, step);
  });
  return [...by.values()].sort((a, b) => a.t - b.t);
}

export type Mark = 'heard' | 'wrong' | 'missed';

export type Follow = {
  steps: Step[];
  /** Slots of the notes that aren't checked, in the stretch being drilled. */
  free: readonly number[];
  /** The step being waited on. */
  at: number;
  /** Per note index: what happened on this pass. */
  marks: Record<number, Mark>;
  /** A wrong note's heard pitch, kept to show beside the right one. */
  was: Record<number, number>;
  speed: number;
  /** Clean passes in a row at this speed. */
  clean: number;
  passes: number;
  /** Set on the pass that just raised the speed, for the speed-up moment. */
  sped: boolean;
  /** The marks of the pass that just ended: the result's heat is built from these. */
  prev: Record<number, Mark>;
};

export function startFollow(riff: Pick<Riff, 'notes'>, speed: number = RAMP.start, span?: readonly [number, number]): Follow {
  return { steps: stepsOf(riff, span), free: [...unscored(riff)].filter((t) => !span || (t >= span[0] && t < span[1])), at: 0, marks: {}, was: {}, speed: clamp(speed), clean: 0, passes: 0, sped: false, prev: {} };
}

export const clamp = (s: number) => Math.min(RAMP.max, Math.max(1, Math.round(s)));

/**
 * A heard note. Exact MIDI only: an octave off is a different note on a riff. A wrong note marks the
 * step and the follower keeps waiting for the right one, so a slip can be fixed in place.
 */
export function hear(f: Follow, midi: number): Follow {
  const step = f.steps[f.at];
  if (!step) return f;
  const target = step.notes[0];
  if (!target) return f;
  const marks = { ...f.marks };
  if (target.midi === midi) {
    for (const n of step.notes) if (marks[n.idx] !== 'wrong') marks[n.idx] = 'heard';
    return advance({ ...f, marks });
  }
  return { ...f, marks: { ...marks, [target.idx]: 'wrong' }, was: { ...f.was, [target.idx]: midi } };
}

/** The playhead passed the current step without it being played: every unplayed note in it is missed. */
export function miss(f: Follow): Follow {
  const step = f.steps[f.at];
  if (!step) return f;
  const marks = { ...f.marks };
  for (const n of step.notes) if (marks[n.idx] !== 'wrong') marks[n.idx] = 'missed';
  return advance({ ...f, marks });
}

/** The playhead went back to the start, so the pass in hand does too. */
export const restartPass = (f: Follow): Follow => ({ ...f, at: 0, marks: {}, was: {} });

function advance(f: Follow): Follow {
  const at = f.at + 1;
  if (at < f.steps.length) return { ...f, at, sped: false };
  return endPass(f);
}

/** Pass end: clean passes count toward the next step up; a slip resets the count, never the speed. */
function endPass(f: Follow): Follow {
  const slipped = Object.values(f.marks).some((m) => m !== 'heard');
  const clean = slipped ? 0 : f.clean + 1;
  const up = clean >= RAMP.cleanToStep && f.speed < RAMP.max;
  return {
    ...f,
    at: 0,
    prev: f.marks,
    marks: {},
    was: {},
    passes: f.passes + 1,
    speed: up ? clamp(f.speed + RAMP.step) : f.speed,
    clean: up ? 0 : clean,
    sped: up,
  };
}
