/** `n` strums moving round `ring` from its first chord: n - 1 changes. */
const round = (ring: string[], n: number) => Array.from({ length: n }, (_, i) => ring[i % ring.length] as string);

/**
 * What the mic hears in a chord drill's result states (chords.tsx OmcResult, RotationResult,
 * TrainerResult): the strums and their spacing, and whether the drill has a last and a best to show.
 * Withheld plays a quarter of the minute and then nothing; zero strums only a chord the drill isn't asking for.
 */
export type ChordRun = { strums: (string | null)[]; every: number; history: boolean };
/** Every fourth strum partial (chordDrill's scripted `G?`). */
const rough = (strums: string[]) => strums.map((s, i) => (i % 4 === 2 ? `${s}?` : s));
/** The trainer's whole run, 40 s a shape in `slots` strums: `right` of them the shape, the rest a miss, so the mic is never quiet. */
const shapes = (slots: number, right: number[]) => ['G', 'D', 'C'].flatMap((c, i) => Array.from({ length: slots }, (_, k) => (k < (right[i] ?? 0) ? c : 'Am')));
export const CHORD_RESULTS: Record<string, Record<string, ChordRun>> = {
  changes: {
    normal: { strums: rough(round(['G', 'C'], 27)), every: 2000, history: true },
    best: { strums: round(['G', 'C'], 34), every: 1700, history: true },
    first: { strums: rough(round(['G', 'C'], 20)), every: 2500, history: false },
    withheld: { strums: round(['G', 'C'], 15), every: 1000, history: true },
    zero: { strums: round(['Am'], 25), every: 2000, history: true },
  },
  rotation: {
    normal: { strums: rough(round(['D', 'A', 'E'], 34)), every: 1700, history: true },
    best: { strums: rough(round(['D', 'A', 'E'], 39)), every: 1500, history: true },
    withheld: { strums: round(['D', 'A', 'E'], 13), every: 1000, history: true },
    zero: { strums: round(['Am'], 25), every: 2000, history: true },
  },
  trainer: {
    normal: { strums: rough(shapes(16, [13, 14, 11])), every: 2490, history: true },
    best: { strums: shapes(16, [15, 16, 13]), every: 2490, history: true },
    first: { strums: rough(shapes(10, [10, 10, 10])), every: 3990, history: false },
    withheld: { strums: round(['G'], 22), every: 1000, history: true },
    zero: { strums: round(['Am'], 30), every: 3000, history: true },
  },
};
