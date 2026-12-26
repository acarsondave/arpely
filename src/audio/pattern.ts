import { patternName } from '../store/model';
import { IN_TIME_MS, MIN_STRUMS, beyondLuck, place } from './groove';

type Stroke = 'down' | 'up' | 'rest';

/** A strum pattern: one stroke per slot, counted the way the sheet counts it. */
export type StrumPattern = {
  name: string;
  strokes: readonly Stroke[];
  /** The spoken count under each slot: "1 & 2 &" in 4/4; in 6/8 "1 2 3 4 5 6", or "1 & 2 &" on to 6 when it strums between clicks. */
  counts: readonly string[];
  /** Slots per click: two with an "&" between clicks, one in 6/8 strummed on the count alone. */
  perClick: 1 | 2;
  /** Slots between the row's dividers: a beat in 4/4, half the bar in 6/8. */
  group: number;
};

const EIGHTHS = ['1', '&', '2', '&', '3', '&', '4', '&'];
const SIX_EIGHT = ['1', '2', '3', '4', '5', '6'];
const SIX_EIGHT_AND = SIX_EIGHT.flatMap((n) => [n, '&']);
/** 6/8 strums are written with this prefix, then a stroke per click ("68.D-DUDU"), or one between clicks too ("68.D--UD-D--UD-"). */
const SIX_EIGHT_PREFIX = '68.';

/**
 * Reads a strum as written in a task: D down, U up, - rest, one character per slot. Eight slots are a
 * 4/4 bar of eighths; "68." and six slots are a 6/8 bar counted per click, twelve one with its "&"s.
 * Anything else is refused.
 */
export function parseStrum(name: string, written: string): StrumPattern {
  const six = written.startsWith(SIX_EIGHT_PREFIX);
  const body = six ? written.slice(SIX_EIGHT_PREFIX.length) : written;
  const counts = !six ? EIGHTHS : body.length === SIX_EIGHT_AND.length ? SIX_EIGHT_AND : SIX_EIGHT;
  if (body.length !== counts.length || !/^[DU-]+$/.test(body)) throw new Error(`Strum "${written}" is not a ${six ? '6/8' : '4/4'} bar of D, U and -`);
  const strokes = [...body].map((c): Stroke => (c === 'D' ? 'down' : c === 'U' ? 'up' : 'rest'));
  const perClick = counts === SIX_EIGHT ? 1 : 2;
  return { name, strokes, counts, perClick, group: six ? 3 * perClick : 2 };
}

/** The built-in patterns, which can't be deleted. A task without its own strum runs the first. */
export const BUILT_IN: readonly StrumPattern[] = [
  parseStrum('Old faithful', 'D-DU-UDU'),
  parseStrum('Down-ups', 'DUDUDUDU'),
  parseStrum('Push', 'D-DU-U-U'),
  parseStrum('6/8 lilt', '68.D-DUDU'),
];

/** Tasks' own patterns, one object each: a drill that renders again must not see a new pattern and start over. */
const own = new Map<string, StrumPattern>();

/** A task's own pattern; null when it has none, or one written by a newer version this one can't read. */
function ownPattern({ title, strum }: { title: string; strum?: string }): StrumPattern | null {
  if (!strum) return null;
  const name = patternName(title);
  const key = `${strum} ${name}`;
  try {
    const pattern = own.get(key) ?? parseStrum(name, strum);
    own.set(key, pattern);
    return pattern;
  } catch (err) {
    console.error('Could not read a task’s strum', err);
    return null;
  }
}

/**
 * The pattern a task drills: its own when it has one, else the built-in or saved pattern (Settings → Strum
 * patterns) its title names. Any other title runs the first built-in, which the drill shows by name.
 */
export function patternOf(task: { title: string; strum?: string }, saved: readonly StrumPattern[] = []): StrumPattern {
  const name = patternName(task.title).toLowerCase();
  return ownPattern(task) ?? [...BUILT_IN, ...saved].find((p) => p.name.toLowerCase() === name) ?? (BUILT_IN[0] as StrumPattern);
}

/** The tally of a Strum patterns take, by slot from the take's first click. */
export type PatternTally = {
  /** Offset of the strum nearest each played slot, in ms: negative is ahead. */
  hits: Map<number, number>;
  /** Slots that should rest but got a strum. */
  extras: Set<number>;
  /** Every strum's offset from its slot, in ms. */
  offsets: number[];
};

export const newPatternTally = (): PatternTally => ({ hits: new Map(), extras: new Set(), offsets: [] });

/** Adds a strum (context time, latency taken off) to the take; the one nearest its slot wins. */
export function tallyPatternStrum(tally: PatternTally, pattern: StrumPattern, t: number, start: number, beat: number) {
  const { index, ms } = place(t, start, beat / pattern.perClick);
  if (index < 0) return;
  tally.offsets.push(ms);
  if (pattern.strokes[index % pattern.strokes.length] === 'rest') {
    tally.extras.add(index);
    return;
  }
  const had = tally.hits.get(index);
  if (had === undefined || Math.abs(ms) < Math.abs(had)) tally.hits.set(index, ms);
}

/** Up slots that must have passed before the take can say the ups are too quiet: two bars of old faithful. */
const QUIET_UP_SLOTS = 6;
/** The downs are heard and all other strums, wherever they landed, are fewer than this share of the ups: the mic isn't hearing the ups. */
const QUIET_UP_SHARE = 0.25;
const HEARD_DOWN_SHARE = 0.6;

export type PatternScore = {
  /** Percent of the pattern's strokes met in time, a strum on a rest counting against; null until enough strums to say. */
  percent: number | null;
  /** The downs are heard but the ups aren't: the take can't be scored as played. */
  quietUp: boolean;
};

/**
 * Scores the take from the first strum heard to `lastSlot`, the last slot already played. A stroke
 * with no strum is not in time; a strum where the pattern rests is a stroke too many. `step` is a slot in seconds.
 */
export function patternScore(tally: PatternTally, pattern: StrumPattern, lastSlot: number, step: number): PatternScore {
  if (!tally.hits.size) return { percent: null, quietUp: false };
  const first = Math.min(...tally.hits.keys(), ...tally.extras);
  let downs = 0, ups = 0, heardDowns = 0, ok = 0;
  for (let i = first; i <= lastSlot; i++) {
    const stroke = pattern.strokes[i % pattern.strokes.length];
    if (stroke === 'rest') continue;
    const ms = tally.hits.get(i);
    if (stroke === 'down') downs++;
    else ups++;
    if (ms === undefined) continue;
    if (stroke === 'down') heardDowns++;
    if (Math.abs(ms) <= IN_TIME_MS) ok++;
  }
  const quietUp = ups >= QUIET_UP_SLOTS && (tally.offsets.length - heardDowns) / ups < QUIET_UP_SHARE && downs > 0 && heardDowns / downs >= HEARD_DOWN_SHARE;
  const strokes = downs + ups + [...tally.extras].filter((i) => i <= lastSlot).length;
  const percent = tally.hits.size < MIN_STRUMS || !strokes ? null : Math.round((100 * ok * beyondLuck(tally.offsets, step)) / strokes);
  return { percent, quietUp };
}
