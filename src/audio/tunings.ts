/* The guitar's tunings. They live here, not in the tuner, because the tuning check before a note drill
   (src/practice) measures against the same strings the tuner does. */

/** A tuning: its name and its six open strings, low to high, as written on the chip (letter, accidental, octave). */
export type Tuning = { name: string; strings: readonly string[] };

export const STANDARD: Tuning = { name: 'Standard', strings: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] };

export const TUNINGS: readonly Tuning[] = [
  STANDARD,
  { name: 'Drop D', strings: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { name: 'Half step down', strings: ['E♭2', 'A♭2', 'D♭3', 'G♭3', 'B♭3', 'E♭4'] },
  { name: 'Open G', strings: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'] },
  { name: 'DADGAD', strings: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'] },
];

export const tuningNamed = (name: string | undefined): Tuning => TUNINGS.find((t) => t.name === name) ?? STANDARD;

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI number of a string name such as "E♭2". */
export function midiOf(name: string): number {
  const step = STEP[name[0] ?? ''];
  const octave = Number(name.at(-1));
  if (step === undefined || !Number.isInteger(octave)) throw new Error(`Not a string name: ${name}`);
  const accidental = name.includes('♭') ? -1 : name.includes('♯') ? 1 : 0;
  return (octave + 1) * 12 + step + accidental;
}

/** How far a pitch sits from a string, in cents, against the chosen reference (`refCents`, see refCentsOf).
    The tuner and the tuning check both measure with this, so they can't disagree. */
export const centsFrom = (midiFloat: number, midi: number, refCents: number) => (midiFloat - midi) * 100 - refCents;

/** Median of a few readings; an even count averages the middle two, so two frames can't let the higher one through alone. */
export function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] ?? 0) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
}

/** The capo's fret, 0 for none or an unreadable value. A shape or fret then sounds this many semitones up. */
export const capoOf = (v: unknown) => (typeof v === 'number' && v > 0 && v <= 12 ? Math.round(v) : 0);

export const REF_DEFAULT = 440;
/** Orchestras and old recordings sit within a few hertz of 440; wider than this is a different tuning. */
export const REF_MIN = 430;
export const REF_MAX = 450;

/** Cents from A4 = 440 to the chosen reference; a stored value out of range is the default. */
export const refCentsOf = (hz: unknown) => (typeof hz === 'number' && hz >= REF_MIN && hz <= REF_MAX ? 1200 * Math.log2(hz / REF_DEFAULT) : 0);
