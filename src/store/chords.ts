/** The chords the detector knows, which a drill can check by ear. */
export const KNOWN_CHORDS = ['A', 'C', 'D', 'E', 'G', 'Am', 'Dm', 'Em', 'F'] as const;

/** A chord's shape, strings 6 to 1 (a fret number, 0 open, x muted), and which finger holds each string ('-' when none does). */
type Shape = readonly [frets: string, fingers: string];

/** The shapes the chord drills use. */
export const DRILL_SHAPES = {
  E: ['022100', '-231--'], A: ['x02220', '--123-'], D: ['xx0232', '---132'], G: ['320003', '21---3'], C: ['x32010', '-32-1-'],
  Em: ['022000', '-23---'], Am: ['x02210', '--231-'], Dm: ['xx0231', '---231'], F: ['133211', '134211'],
  E7: ['020100', '-2-1--'], A7: ['x02020', '--2-3-'], D7: ['xx0212', '---213'], Fmaj7: ['xx3210', '--321-'], B7: ['x21202', '-213-4'],
} as const satisfies Record<string, Shape>;

/**
 * More shapes a song chart can use, in root order. They show and play in songs, but no drill offers them: the
 * detector can't hear them yet, so it would mark them wrong.
 */
const SONG_SHAPES = {
  Amaj7: ['x02120', '--213-'], Am7: ['x02010', '--2-1-'], Asus2: ['x02200', '--12--'], Asus4: ['x02230', '--124-'], 'A/C#': ['x42220', '-3111-'], 'Am/G': ['302210', '4-231-'], Ab: ['466544', '134211'],
  Bb: ['x13331', '-12341'], Bbm: ['x13321', '-13421'], Bbmaj7: ['x13231', '-13241'], B: ['x24442', '-12341'], Bm: ['x24432', '-13421'], Bm7: ['x20202', '-1-2-3'],
  C7: ['x32310', '-3241-'], Cm: ['x35543', '-13421'], Cmaj7: ['x32000', '-32---'], Cadd9: ['x32033', '-21-34'], Csus4: ['x33011', '-34-11'], 'C/G': ['332010', '342-1-'], 'C/E': ['032010', '-32-1-'], 'C/B': ['x22010', '-23-1-'],
  'C#': ['x46664', '-12341'], 'C#m': ['x46654', '-13421'],
  Dm7: ['xx0211', '---211'], Dmaj7: ['xx0222', '---111'], Dsus2: ['xx0230', '---13-'], Dsus4: ['xx0233', '---134'], 'D/F#': ['200232', '1--243'], 'D/A': ['x00232', '---132'],
  Eb: ['xx1343', '--1243'], Em7: ['022030', '-23-4-'], Emaj7: ['021100', '-312--'], Esus4: ['022200', '-234--'],
  Fm: ['133111', '134111'], F7: ['131211', '131211'], 'F/C': ['x33211', '-34211'], 'F#': ['244322', '134211'], 'F#m': ['244222', '134111'], 'F#m7': ['242222', '131111'],
  G6: ['320000', '21----'], G7: ['320001', '32---1'], Gm: ['355333', '134111'], Gmaj7: ['320002', '32---1'], Gsus4: ['3x0013', '3---14'], 'G/B': ['x20033', '-1--34'], 'G#m': ['466444', '134111'],
} as const satisfies Record<string, Shape>;

/** Every chord a song chart can hold. */
export type ChordName = keyof typeof DRILL_SHAPES | keyof typeof SONG_SHAPES;
/** Every shape by name; undefined for a name nobody has drawn. */
export const SHAPES: Readonly<Partial<Record<string, Shape>>> = { ...DRILL_SHAPES, ...SONG_SHAPES };
export const isChord = (name: unknown): name is ChordName => typeof name === 'string' && Object.hasOwn(SHAPES, name);

/** Whether a character of a shape is a pressed string. */
export const fretted = (c: string) => c !== 'x' && c !== '0';
/** A diagram shows this many frets. */
export const FRETS = 4;
/** The fret a diagram's first row stands for: 1, unless the shape reaches past the fourth fret. */
export const firstFret = (shape: string) => {
  const frets = [...shape].filter(fretted).map(Number);
  return Math.max(...frets) > FRETS ? Math.min(...frets) : 1;
};
