/*
 * The built-in song charts, carried over from Daily Fret's catalogue. Chords only: no lyric is
 * charted, by rule, so nothing here can drift into reproducing a song's words.
 *
 * A strum is D down, U up, X a muted slap and `-` a slot the arm passes through. Strings are kept as
 * the sheets wrote them: the gridded ones (`D-XU-UX-`) are one symbol per slot, the shorthand ones
 * (`DD`, `DDUUDU`) are arrows only. strum.ts decides how each sits on the bar's count.
 */

import type { ChordName } from '../store/chords';
import type { Chorded } from './barChords';

export type Bar<N extends string = string> = Chorded<N> & {
  /** This bar's strum when it differs from the song's. */
  strum?: string;
  /** A small label over the cell, e.g. `riff`. */
  tag?: string;
};

type Section<N extends string> = {
  label: string;
  bars: Bar<N>[];
  /**
   * Where the section's first downbeat lands in the linked recording. Each section carries its own
   * anchor because half a percent of tempo error is a whole bar out by the last chorus; interpolating
   * only inside a section keeps the error to a tenth of a second. Tapped in by the song editor, never
   * typed: a guessed anchor puts the chart on the wrong chord.
   */
  atSeconds?: number;
};

type StrumPattern = {
  pattern: string;
  /**
   * 1 for one slot per click (a 6/8 song counted in eighths), 2 for eighths (the default), 4 for
   * sixteenths. Which grid a song is counted on is a claim about the record.
   */
  slotsPerBeat?: 1 | 2 | 4;
  beatsPerBar?: number;
  name?: string;
};

/** `N` as in barChords.ts: the built-in songs keep to chords with a shape. */
export type Song<N extends string = string> = {
  id: string;
  title: string;
  artist: string;
  /** The tempo of the count the chart is written in. */
  bpm: number;
  /** Beats per bar; 6 for a 6/8 song counted in eighth-note clicks. */
  beatsPerBar: number;
  /** Fret the capo goes on so these shapes sound the record's key. Absent: the chart is in the record's key. */
  capo?: number;
  strum: string;
  /** Every strum is slot for slot (the chart editor's), so none is read as a sheet's shorthand. */
  slotted?: true;
  /** Phrases checked against a sheet, slot for slot; the strum strip prefers them. */
  strumPatterns?: StrumPattern[];
  /** Each chord once, for the shapes; a lesson may use one nobody has drawn. */
  chords: N[];
  sections: Section<N>[];
  /** The record, for play-along. */
  youtubeId?: string;
  /** A tutorial: a way to learn the song, never something that keeps time with the chart. */
  lessonYoutubeId?: string;
  /** Where the music starts in the linked video. */
  startSeconds?: number;
  /** Where the last charted bar ends in the recording; the final section has no next anchor to aim at. */
  endSeconds?: number;
  /** Material differences from the linked recording, shown before play. */
  arrangementNote?: string;
};

const bars = (...chords: ChordName[]): Bar<ChordName>[] => chords.map((chord) => ({ chord }));
const loop = (n: number, ...chords: ChordName[]): Bar<ChordName>[] => Array.from({ length: n }, () => bars(...chords)).flat();
const withStrum = (strum: string, list: Bar<ChordName>[]): Bar<ChordName>[] => list.map((b) => ({ ...b, strum }));

// --- Wild Thing (The Troggs) ---
// The chart's "G A G A" turnaround is a quick open-strings-into-A figure. Open strings can't be
// detected, so the riff targets the A inside it and stays one joined cell.
const RIFF: Bar<ChordName> = { chord: 'A', strum: 'DDDD', tag: 'riff' };
// The held E before a chorus: six downs on one chord.
const HELD_E: Bar<ChordName> = { chord: 'E', strum: 'DDDDDD' };
const WT_CHORUS = bars('A', 'D', 'E', 'D', 'A', 'D', 'E', 'D', 'D', 'A', 'D', 'E', 'D', 'A', 'D', 'E');
const WT_VERSE: Bar<ChordName>[] = [RIFF, ...bars('A'), RIFF, ...bars('A'), RIFF, ...bars('A', 'A')];

const wildThing: Song<ChordName> = {
  id: 'wild-thing',
  title: 'Wild Thing',
  artist: 'The Troggs',
  // 103: the databases print about 206, which is the eighth-note count; the A-D-E vamp is one chord a bar at half of it.
  bpm: 103,
  beatsPerBar: 4,
  strum: 'DD',
  chords: ['A', 'D', 'E'],
  youtubeId: 'gSWInYFVksg',
  sections: [
    { label: 'Intro', bars: [...bars('A', 'D'), HELD_E] },
    { label: 'Chorus', bars: WT_CHORUS },
    { label: 'Verse 1', bars: WT_VERSE },
    { label: 'Interlude', bars: loop(2, 'A', 'D', 'E', 'D') },
    { label: 'Chorus', bars: WT_CHORUS },
    { label: 'Interlude', bars: [...loop(3, 'A', 'D', 'E', 'D'), ...bars('A', 'D', 'E')] },
    { label: 'Verse 2', bars: WT_VERSE },
    { label: 'Interlude', bars: [...loop(1, 'A', 'D', 'E', 'D'), ...bars('A', 'D'), HELD_E] },
    { label: 'Chorus', bars: [...WT_CHORUS, ...loop(2, 'A', 'D', 'E')] },
  ],
};

const threeLittleBirds: Song<ChordName> = {
  id: 'three-little-birds',
  title: 'Three Little Birds',
  artist: 'Bob Marley',
  bpm: 74,
  beatsPerBar: 4,
  strum: 'DDUUDU',
  chords: ['A', 'D', 'E'],
  sections: [
    { label: 'Chorus', bars: bars('A', 'A', 'D', 'A', 'E', 'A') },
    { label: 'Verse', bars: bars('A', 'A', 'D', 'A', 'E', 'A') },
    { label: 'Chorus', bars: bars('A', 'A', 'D', 'A', 'E', 'A') },
  ],
};

const badMoonRising: Song<ChordName> = {
  id: 'bad-moon-rising',
  title: 'Bad Moon Rising',
  artist: 'Creedence Clearwater Revival',
  // 90, the half-time count of the 179 the databases print: this chart is written one chord a bar.
  bpm: 90,
  beatsPerBar: 4,
  strum: 'DDUUDU',
  chords: ['D', 'A', 'G'],
  sections: [
    { label: 'Verse', bars: bars('D', 'A', 'G', 'D') },
    { label: 'Chorus', bars: bars('G', 'D', 'A', 'G', 'D') },
    { label: 'Verse', bars: bars('D', 'A', 'G', 'D') },
  ],
};

const knockinOnHeavensDoor: Song<ChordName> = {
  id: 'knockin-on-heavens-door',
  title: 'Knockin’ on Heaven’s Door',
  artist: 'Bob Dylan',
  bpm: 140,
  beatsPerBar: 4,
  strum: 'DDUUDU',
  chords: ['G', 'D', 'Am', 'C'],
  sections: [
    { label: 'Verse', bars: bars('G', 'D', 'Am', 'Am', 'G', 'D', 'C', 'C') },
    { label: 'Verse', bars: bars('G', 'D', 'Am', 'Am', 'G', 'D', 'C', 'C') },
    { label: 'Chorus', bars: bars('G', 'D', 'C', 'C', 'G', 'D', 'C', 'C') },
  ],
};

// The record is in Cm/Gm; this is the same pattern in open Am/Em (JustinGuitar SG-026, Ultimate Guitar),
// so the capo on 3 is what lines it up with the record.
const iBelongToYou: Song<ChordName> = {
  id: 'i-belong-to-you',
  title: 'I Belong to You',
  artist: 'Lenny Kravitz',
  bpm: 87,
  beatsPerBar: 4,
  capo: 3,
  strum: 'DD',
  chords: ['Am', 'Em'],
  youtubeId: 'ucvLuGgsGS8',
  sections: [
    { label: 'Intro', bars: bars('Am', 'Em') },
    { label: 'Verse 1', bars: loop(2, 'Am', 'Em') },
    { label: 'Chorus', bars: loop(3, 'Am', 'Em') },
    { label: 'Verse 2', bars: loop(4, 'Am', 'Em') },
    { label: 'Chorus', bars: loop(3, 'Am', 'Em') },
    { label: 'Solo', bars: loop(2, 'Am', 'Em') },
    { label: 'Chorus', bars: loop(2, 'Am', 'Em') },
    { label: 'Outro', bars: bars('Em') },
  ],
};

// Played open in Em/Am against a record in G sharp minor (JustinGuitar SG-031, Ultimate Guitar): capo 4.
const sing: Song<ChordName> = {
  id: 'sing-ed-sheeran',
  title: 'Sing',
  artist: 'Ed Sheeran',
  bpm: 120,
  beatsPerBar: 4,
  capo: 4,
  strum: 'DDUUDU',
  chords: ['Em', 'Am'],
  youtubeId: 'tlYcUqEPN58',
  sections: [
    { label: 'Intro', bars: bars('Em', 'Em') },
    { label: 'Verse 1', bars: loop(2, 'Em', 'Am') },
    { label: 'Pre-chorus', bars: loop(2, 'Em', 'Am') },
    { label: 'Chorus', bars: bars('Em', 'Am', 'Em') },
    { label: 'Verse 2', bars: loop(2, 'Em', 'Am') },
    { label: 'Pre-chorus', bars: loop(2, 'Em', 'Am') },
    { label: 'Chorus', bars: bars('Em', 'Am', 'Em') },
    { label: 'Bridge', bars: loop(2, 'Em', 'Am') },
    { label: 'Chorus', bars: loop(2, 'Em', 'Am') },
  ],
};

// Dm and Em the whole way through. The record moves from a slow half (one strum left to ring) to a fast
// half in straight eighths from Verse 3; the sheet's Dm*/Em* there are the same chords up the neck, and
// the open shapes are the right ones to learn them on.
const FAST = 'DUDUDUDU';
const fiveOhFive: Song<ChordName> = {
  id: '505-arctic-monkeys',
  title: '505',
  artist: 'Arctic Monkeys',
  bpm: 140,
  beatsPerBar: 4,
  strum: 'D',
  chords: ['Dm', 'Em'],
  youtubeId: 'd8CR8fSTm-Y',
  startSeconds: 50,
  sections: [
    { label: 'Intro', bars: loop(2, 'Dm', 'Em') },
    { label: 'Chorus', bars: loop(4, 'Dm', 'Em') },
    { label: 'Verse 1', bars: loop(3, 'Dm', 'Em') },
    { label: 'Instrumental', bars: loop(1, 'Dm', 'Em') },
    { label: 'Verse 2', bars: loop(4, 'Dm', 'Em') },
    { label: 'Chorus', bars: loop(4, 'Dm', 'Em') },
    { label: 'Interlude', bars: loop(4, 'Dm', 'Em') },
    { label: 'Verse 3 (fast)', bars: withStrum(FAST, loop(4, 'Dm', 'Em')) },
    { label: 'Chorus (fast)', bars: withStrum(FAST, loop(4, 'Dm', 'Em')) },
    { label: 'Solo', bars: withStrum(FAST, loop(4, 'Dm', 'Em')) },
    { label: 'Outro', bars: withStrum(FAST, loop(2, 'Dm', 'Em')) },
  ],
};

// The record is in B minor; Am C Em D is the beginner transposition a whole tone down, so capo 2 is not
// optional. One chord a bar. The strum follows Marty Schwartz's lesson,
// re-gridded on sixteenths: the arm is a pendulum, and exactly two rests make every
// stroke face the way the arm is already moving. `strum` holds the first half, all one chart bar has room for.
const getLucky: Song<ChordName> = {
  id: 'get-lucky',
  title: 'Get Lucky',
  artist: 'Daft Punk',
  bpm: 116,
  beatsPerBar: 4,
  capo: 2,
  strum: 'D--UX--U',
  strumPatterns: [{ pattern: 'D--UX--U-U-UDUDU', slotsPerBeat: 4 }],
  chords: ['Am', 'C', 'Em', 'D'],
  sections: [
    { label: 'Intro', bars: loop(2, 'Am', 'C', 'Em', 'D') },
    // The verse comes in on a D, ahead of the loop's own Am.
    { label: 'Verse 1', bars: bars('D', 'Am', 'C', 'Em', 'D', 'Am', 'C', 'Em', 'D') },
    { label: 'Pre-chorus', bars: loop(2, 'Am', 'C', 'Em', 'D') },
    { label: 'Chorus', bars: loop(3, 'Am', 'C', 'Em', 'D') },
    { label: 'Verse 2', bars: bars('D', 'Am', 'C', 'Em', 'D', 'Am', 'C', 'Em', 'D') },
    { label: 'Pre-chorus', bars: loop(2, 'Am', 'C', 'Em', 'D') },
    { label: 'Chorus', bars: loop(3, 'Am', 'C', 'Em', 'D') },
    { label: 'Outro', bars: loop(3, 'Am', 'C', 'Em', 'D') },
  ],
};

// Counted on the eighth-note click, six to a bar, so `bpm` is three times the dotted-quarter figure most
// sites quote. Checked against a chord sheet (Ultimate Guitar 910099), Songsterr and the record: 127 bars, capo 2
// G D Am C is the record's A E Bm D exactly. 157, not 156: at 156 the chart fell a bar behind by the end.
// The strum is the sheet's, one slot per click.
const FADE_STRUM = 'D-DUDU';
const FIY = bars('G', 'D', 'Am', 'Am');
const FIY_TURN = bars('G', 'D', 'Am', 'C');
const fiy = (n: number) => Array.from({ length: n }, () => FIY).flat();
const fadeIntoYou: Song<ChordName> = {
  id: 'fade-into-you',
  title: 'Fade Into You',
  artist: 'Mazzy Star',
  bpm: 157,
  beatsPerBar: 6,
  capo: 2,
  strum: FADE_STRUM,
  strumPatterns: [{ pattern: FADE_STRUM, slotsPerBeat: 1, beatsPerBar: 6, name: 'Fade Into You' }],
  chords: ['G', 'D', 'Am', 'C'],
  // Album audio from the official channel; the VEVO video is a shorter edit that won't line up.
  youtubeId: 'avv2IIdDnnk',
  lessonYoutubeId: 'iDdUpxZQhpc',
  sections: [
    { label: 'Intro', bars: fiy(2) },
    { label: 'Verse 1', bars: fiy(8) },
    { label: 'Chorus', bars: [...fiy(2), ...FIY_TURN, ...FIY] },
    { label: 'Solo', bars: [...fiy(2), ...FIY_TURN, ...FIY] },
    { label: 'Verse 2', bars: fiy(4) },
    { label: 'Chorus', bars: [...fiy(2), ...FIY_TURN, ...fiy(3), ...FIY_TURN, ...FIY] },
    { label: 'Outro', bars: [...FIY, ...bars('G', 'D', 'Am')] },
  ],
};

// From a chord sheet (Ultimate Guitar 1724608): capo 2, so G Em C D sound the record's A F#m D E, one chord a bar
// round one eight-bar cycle. 119, not the sheet's 120: the record averages 119.0, and at 120 the chart
// is 1.5 s ahead by bar 73. The strum is the sheet's "whole song" pattern on eighths.
const SBM_STRUM = 'D-XU-UX-';
const SBM = bars('G', 'G', 'Em', 'Em', 'C', 'D', 'G', 'G');
const sbm = (n: number) => Array.from({ length: n }, () => SBM).flat();
const standByMe: Song<ChordName> = {
  id: 'stand-by-me',
  title: 'Stand By Me',
  artist: 'Ben E. King',
  bpm: 119,
  beatsPerBar: 4,
  capo: 2,
  strum: SBM_STRUM,
  strumPatterns: [{ pattern: SBM_STRUM, name: 'Stand By Me' }],
  chords: ['G', 'Em', 'C', 'D'],
  youtubeId: 'b-D5yAAXYng',
  lessonYoutubeId: 'kvAFzZjGlCg',
  sections: [
    { label: 'Intro', bars: sbm(1) },
    { label: 'Verse 1', bars: sbm(2) },
    { label: 'Chorus', bars: sbm(1) },
    { label: 'Verse 2', bars: sbm(2) },
    { label: 'Chorus', bars: sbm(1) },
    { label: 'Solo', bars: sbm(2) },
    { label: 'Chorus', bars: sbm(2) },
  ],
};

export const SONGS: readonly Song<ChordName>[] = [
  wildThing,
  threeLittleBirds,
  badMoonRising,
  knockinOnHeavensDoor,
  iBelongToYou,
  sing,
  fiveOhFive,
  getLucky,
  fadeIntoYou,
  standByMe,
];

export const songById = (id: string | null | undefined) => SONGS.find((s) => s.id === id);

/** The curriculum names its module songs by title (plan/curriculum.ts); this finds the chart for one. */
export const songByTitle = (title: string) => SONGS.find((s) => s.title.toLowerCase() === title.toLowerCase());
