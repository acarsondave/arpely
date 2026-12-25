import type { LessonSong } from '../store/lessonSong';
import { readableLesson } from './lessonChart';

/** The reading can't become a song: what the computer handed over is damaged, or from a version this one can't read. */
export class ReadingError extends Error {}

/** The learner's own songs, as every version of the app opens them; any other id could stand in for a built-in song. */
const OWN_ID = /^my-[a-z0-9-]{1,61}$/;

/** Every id a list uses, or an error when one is used twice: answers find their chord by id. */
function idsOf(what: string, all: readonly { id: string }[]): Set<string> {
  const ids = new Set(all.map((x) => x.id));
  if (ids.size !== all.length) throw new ReadingError(`Two ${what} share an id`);
  return ids;
}

function known(what: string, ids: ReadonlySet<string>, used: readonly string[]) {
  const lost = used.find((id) => !ids.has(id));
  if (lost !== undefined) throw new ReadingError(`No ${what} has the id ${lost}`);
}

/**
 * What a computer read from a lesson video, as the song that is checked and saved. Nothing the reading was unsure of is
 * dropped or settled here. Its id is the song's for good, so a lesson read twice never becomes two songs.
 */
export function songFrom(reading: unknown, now: number): LessonSong {
  if (!reading || typeof reading !== 'object') throw new ReadingError('Not a reading');
  const r = reading as Record<string, unknown>;
  if (r.reading !== 1) throw new ReadingError(`Unknown reading version ${String(r.reading)}`);
  const song: unknown = {
    id: r.id, format: 2, title: r.title, artist: r.artist, capo: r.capo, bpm: r.bpm, beatsPerBar: r.beatsPerBar, tuning: r.tuning,
    strums: r.strums, sections: r.parts, order: r.order, doubts: r.doubts, notes: r.notes, lesson: r.video, updatedAt: now,
  };
  if (!readableLesson(song)) throw new ReadingError('The reading is damaged');
  if (!OWN_ID.test(song.id)) throw new ReadingError(`Not a song's id: ${song.id}`);
  const chords = idsOf('chords', song.sections.flatMap((p) => p.chords));
  if (!chords.size) throw new ReadingError('The reading has no chords');
  const parts = idsOf('parts', song.sections);
  const strums = idsOf('strums', song.strums);
  idsOf('doubts', song.doubts);
  known('part', parts, song.order);
  known('strum', strums, [...song.sections.flatMap((p) => p.strum ?? []), ...song.doubts.flatMap((d) => d.strum ?? [])]);
  known('chord', chords, song.doubts.flatMap((d) => d.chords ?? []));
  // The song is edited; the reading it came from is kept as it was.
  return structuredClone(song);
}
