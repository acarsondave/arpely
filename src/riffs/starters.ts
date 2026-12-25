import type { UserRiff } from '../store/db';
import { RAMP } from './follow';
import type { Note } from './model';

/*
 * The ready-made riffs: the ones taught in Justin Guitar's Grade 1 and 2 beginner course, easiest first. Each was
 * written out from the tab on its lesson page (`source`) and compared with it note by note by a second reader; none is
 * from memory. The lessons print no tempo, so it is the one listed for the recording. A riff repeats, so a lead-in played only once is left out.
 *
 * A bar is written as "count:string-fret", low string E to high string e: "2+:A7" is the 7th fret of the A string on
 * the "+" of 2. Notes joined with "&" are played together.
 */

type Starter = { id: string; name: string; source: string; /** Beats a minute. */ tempo: number; /** Slots in a beat. */ beat: number; bars: string[] };

const LESSONS = 'https://www.justinguitar.com/guitar-lessons/';
const STRING: Record<string, number> = { e: 0, B: 1, G: 2, D: 3, A: 4, E: 5 };
/** Where in its beat a count falls; "t" and "l" are the "trip" and "let" of three notes spread over two beats. */
const PART: Record<string, number> = { '': 0, e: 1 / 4, '+': 1 / 2, a: 3 / 4, t: 2 / 3, l: 4 / 3 };

const STARTERS: Starter[] = [
  {
    id: 'starter-peter-gunn', name: 'Peter Gunn', source: `${LESSONS}peter-gunn-theme-b1-207`, tempo: 120, beat: 2,
    bars: [
      '1:E0 1+:E0 2:E2 2+:E0 3:E3 3+:E0 4:E5 4+:E4',
    ],
  },
  {
    id: 'starter-seven-nation-army', name: 'Seven Nation Army', source: `${LESSONS}seven-nation-army-b1-309`, tempo: 123, beat: 6,
    bars: [
      '1:A7 2+:A7 3:A10 3t:A7 3l:A5',
      '1:A3 3:A2',
      '1:A7 2+:A7 3:A10 3t:A7 3l:A5',
      '1:A3 1t:A5 1l:A3 3:A2',
    ],
  },
  {
    id: 'starter-sunshine-of-your-love', name: 'Sunshine of Your Love', source: `${LESSONS}sunshine-of-your-love-b1-406`, tempo: 115, beat: 2,
    bars: [
      '1:A5 1+:A5 2:A3 2+:A5 3+:E5 4+:E4',
      '1+:E3 2+:A5 3:D3 4:A5',
    ],
  },
  {
    id: 'starter-come-as-you-are', name: 'Come As You Are', source: `${LESSONS}riff-come-as-you-are-b1-506`, tempo: 120, beat: 2,
    bars: [
      '1:E2 2:A0 2+:E2 3:A0 3+:E2 4:E2 4+:E1',
      '1:E0 1+:A2 2:E0 2+:E0 3+:A2 4:E0 4+:E1',
    ],
  },
  {
    id: 'starter-californication', name: 'Californication', source: `${LESSONS}californication-riff-b2-908`, tempo: 96, beat: 2,
    bars: [
      '1:A0 1+:D2 2:B0 2+:B1',
      '1:E1 1+:A3 2:G0 2+:G2',
    ],
  },
  {
    id: 'starter-la-bamba', name: 'La Bamba', source: `${LESSONS}la-bamba-riff-bg-1009`, tempo: 150, beat: 2,
    bars: [
      '1:A3 2:D2 2+:D0 3:D3 4:G2 4+:G0',
      '1+:E3 2:A2 2+:D0 3:D3 3+:D3 4:D2 4+:D0',
    ],
  },
  {
    id: 'starter-enter-sandman', name: 'Enter Sandman', source: `${LESSONS}enter-sandman-bg-1205`, tempo: 123, beat: 2,
    bars: [
      '1+:A7 2:D5 2+:E6 3:E5 4:A7 4+:E0',
      '1+:A7 2:D5 2+:E6 3:E5 4:A7 4+:E0',
    ],
  },
  {
    id: 'starter-la-bamba-pairs', name: 'La Bamba with two-string notes', source: `${LESSONS}la-bamba-riff-bg-1009`, tempo: 150, beat: 2,
    bars: [
      '1:A3 2:D2 2+:D0 3:D3&G2 4:G2&B1 4+:G0&B0',
      '1+:E3 2:A2 2+:D0 3:D3 3+:D3 4:D2 4+:D0',
    ],
  },
  {
    id: 'starter-wish-you-were-here', name: 'Wish You Were Here', source: `${LESSONS}wish-you-were-here-riff-for-beginners-b2-808`, tempo: 61, beat: 4,
    bars: [
      '1:D2 2:D2&G0&B3&e3 2a:D2&G0&B3&e3 3e:D2&G0&B3&e3 3+:D2&G0&B3&e3 4:G0 4+:D2',
      '1:D0 1a:E3&D0&G0&B3&e3 2:E3&D0&G0&B3&e3 2+:E3&D0&G0&B3&e3 3+:E3 4:A0 4e:A2 4+:D0',
      '1:D2 2:D2&G0&B3&e3 2a:D2&G0&B3&e3 3e:D2&G0&B3&e3 3+:D2&G0&B3&e3 4:G0 4+:D2',
      '1:D0 1a:E3&D0&G0&B3&e3 2:E3&D0&G0&B3&e3 2+:E3&D0&G0&B3&e3 3+:E3 4:A0 4e:A2 4+:D0',
      '1:D2 2:D2&G0&B3&e3 2a:D2&G0&B3&e3 3e:D2&G0&B3&e3 3+:D2 4:D0 4+:A2',
      '1:A0 2:D2&G2&B3&e3 2a:D2&G2&B3&e3 3e:D2&G2&B3&e3 3+:D2&G2&B3&e3 4:A0 4e:A2 4+:D0',
      '1:D2 2:D2&G0&B3&e3 2a:D2&G0&B3&e3 3e:D2&G0&B3&e3 3+:D2 4:D0 4+:A2',
      '1:A0 2:D2&G2&B3&e3 2a:D2&G2&B3&e3 3e:D2&G2&B3&e3 3+:D2&G2&B3&e3 4:A0 4e:A2 4+:A0',
      '1:E3&D0&G0&B3&e3 2:E3&D0&G0&B3&e3 2a:E3&D0&G0&B3&e3 3e:E3&D0&G0&B3&e3 3+:E3&D0&G0&B3&e3 4:E3&D0&G0&B3&e3',
      '1:E3&D0&G0&B3&e3 2:E3&D0&G0&B3&e3 2a:E3&D0&G0&B3&e3 3e:E3&D0&G0&B3&e3 3+:E3 4:A0 4e:A2 4+:D0',
    ],
  },
];

function notesOf({ bars, beat }: Starter): Note[] {
  return bars.flatMap((bar, i) =>
    bar.split(' ').flatMap((word) => {
      const m = /^(\d)([e+atl]?):(.+)$/.exec(word);
      if (!m?.[3]) throw new Error(`Not a note: ${word}`);
      const t = i * 4 * beat + Math.round((Number(m[1]) - 1 + (PART[m[2] ?? ''] ?? 0)) * beat);
      return m[3].split('&').map((n) => ({ s: STRING[n.charAt(0)] ?? 0, f: Number(n.slice(1)), t })).sort((a, b) => a.s - b.s);
    }),
  );
}

/** As a player who has never opened them has them: 0 edits, not played. */
export const STARTER_RIFFS: readonly UserRiff[] = STARTERS.map((r) => ({
  id: r.id, name: r.name, bpm: r.tempo * r.beat, tempo: r.tempo, slots: r.bars.length * 4 * r.beat, bar: 4 * r.beat, beat: r.beat, notes: notesOf(r), speed: RAMP.start, updatedAt: 0,
}));
const byId = new Map(STARTER_RIFFS.map((r) => [r.id, r]));
export const starterById = (id: string) => byId.get(id);

/** A ready-made riff as this player has it: their edit when they made one, and their progress either way. */
export function withStored(stock: UserRiff, stored: UserRiff | undefined): UserRiff {
  if (!stored) return stock;
  if (stored.updatedAt > 0) return stored;
  const { speed, clean, bestClean, playedAt } = stored;
  return { ...stock, speed, ...(clean === undefined ? {} : { clean }), ...(bestClean === undefined ? {} : { bestClean }), ...(playedAt === undefined ? {} : { playedAt }) };
}
