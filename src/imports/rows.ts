import type { ImportRecord, LessonSong } from '../store/lessonSong';
import type { Job } from './helperTypes';
import type { Ready } from './runner';
import { videoIn } from './links';

/* The list on screen. The library's own records decide what is in it; the helper only says how far each one is. */

/** Where a lesson is shown. `saved`: kept until setup is done, or until a computer opens Arpely. */
export type Place = 'ready' | 'needs' | 'looking' | 'now' | 'waiting' | 'next' | 'saved' | 'elsewhere';
export type Row = {
  id: string;
  record: ImportRecord;
  at: Place;
  /** What the helper on this computer says of it. */
  job?: Job;
  /** Read, and waiting to be checked. */
  chart?: LessonSong;
  /** The helper and Arpely can't agree on it, so it can't go on by itself. */
  damaged?: boolean;
};

const PLACE_OF: Record<Job['state'], Place> & Partial<Record<string, Place>> = { looking: 'looking', refused: 'needs', ask: 'needs', failed: 'needs', nothing: 'needs', queued: 'next', running: 'now', waiting: 'waiting', ready: 'now' };

/** `can`: this computer is set up to import. `mine`: the ids it goes by. */
export function rowsOf(records: ReadonlyMap<string, ImportRecord>, charts: readonly LessonSong[], said: Ready | null, { can, mine }: { can: boolean; mine: readonly string[] }): Row[] {
  const jobs = new Map(said?.state.jobs.map((j) => [j.id, j]));
  const charted = new Set(charts.map((c) => c.id));
  // A chart can be here a moment before its record says so, and one lesson is one row.
  const open = [...records.values()].filter((r) => !r.ended && !charted.has(r.id)).sort((a, b) => a.place - b.place || (a.id < b.id ? -1 : 1));
  const rows = open.map((record): Row => {
    const { id, last } = record;
    const job = jobs.get(id);
    if (said?.damaged.has(id)) return { id, record, at: 'needs', job, damaged: true };
    // A newer helper may name a state this version doesn't know. The lesson still shows.
    if (job) return { id, record, at: PLACE_OF[job.state] ?? 'next', job };
    if (last && !mine.includes(last.computer.id)) return { id, record, at: 'elsewhere' };
    if (!can) return { id, record, at: 'saved' };
    // Before the helper has answered on this visit, nothing is known but that it had it.
    return { id, record, at: last || !said ? 'next' : 'looking' };
  });
  const ready = charts
    .map((chart): Row => ({ id: chart.id, chart, at: 'ready', record: records.get(chart.id) ?? { id: chart.id, link: `https://youtu.be/${chart.lesson.id}`, place: 0, updatedAt: 0 } }))
    .sort((a, b) => a.record.place - b.record.place);
  return [...ready, ...rows];
}

export const titleOf = ({ chart, job, record }: Row) => chart?.title ?? job?.video?.title ?? record.video?.title ?? record.link.replace(/^https?:\/\/(www\.)?/, '');
export const videoOf = ({ chart, job, record }: Row) => chart?.lesson.id ?? job?.video?.id ?? record.video?.id ?? videoIn(record.link);
export const secondsOf = ({ job, record }: Row) => job?.video?.seconds ?? record.video?.seconds ?? null;

/** What is already here of a lesson about to be added: its song, its chart to check, or its place in the list. */
export type Have = { is: 'song' | 'chart' | 'listed'; id: string; title: string };
export function haveOf(link: string, records: ReadonlyMap<string, ImportRecord>, songs: readonly LessonSong[]): Have | null {
  const video = videoIn(link);
  if (!video) return null;
  const song = songs.find((s) => s.lesson.id === video);
  if (song) return { is: song.draft ? 'chart' : 'song', id: song.id, title: song.title };
  const listed = [...records.values()].find((r) => !r.ended && (r.video?.id ?? videoIn(r.link)) === video);
  return listed ? { is: 'listed', id: listed.id, title: listed.video?.title ?? listed.link } : null;
}

/** The one line on Songs that says how imports are going, what needs a person first. Null when there are none. */
export function summary(rows: readonly Row[], { held, asking, phone }: { held: boolean; asking: boolean; phone: boolean }): string | null {
  const n = (...at: Place[]) => rows.filter((r) => at.includes(r.at)).length;
  const [ready, needs, saved, away] = [n('ready'), n('needs'), n('saved'), n('elsewhere')];
  const toAsk = asking ? n('waiting') : 0;
  const going = n('now', 'next', 'waiting', 'looking') - toAsk;
  const parts = [
    ready && `${ready} ready to check`,
    needs && `${needs} ${needs === 1 ? 'needs' : 'need'} you`,
    toAsk && `${toAsk} waiting for you to ask Claude`,
    going && `${going} ${held ? 'on hold' : 'importing'}`,
    saved && `${saved} waiting for ${phone ? 'your computer' : 'setup'}`,
    away && `${away} on another computer`,
  ];
  return parts.filter(Boolean).join(' · ') || null;
}
