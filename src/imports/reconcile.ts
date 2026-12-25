import type { ImportRecord } from '../store/lessonSong';
import type { HelperState } from './helperTypes';

/*
 * The library's list and the helper's, brought into step. The library decides what is wanted, since it is what every
 * device shares and what outlives the helper; the helper decides how far each lesson has got.
 */

/** `before`: ids this computer had when the helper was installed earlier. */
type Computer = { id: string; name: string; before?: readonly string[] };
export type Todo = {
  /** Lessons the helper doesn't list. `had`: it once did, so it may still hold the work, or the finished reading. */
  add: { id: string; link: string; had: boolean }[];
  /** Removed here or on another device, or finished by another computer, but still on this one's list. */
  stop: string[];
  /** Read, and not in the library yet. */
  collect: string[];
  /** Read, and in the library already: the helper can let go of them. */
  letGo: string[];
  /** The waiting lessons in the order the library has them, when the helper's differs. */
  order: string[] | null;
  /** What the helper says that the library doesn't know yet. */
  records: ImportRecord[];
};

export function reconcile(records: ReadonlyMap<string, ImportRecord>, helper: Pick<HelperState, 'jobs' | 'ai'>, { id, name, before = [] }: Computer, now: number): Todo {
  const jobs = new Map(helper.jobs.map((j) => [j.id, j]));
  const wanted = [...records.values()].filter((r) => !r.ended).sort((a, b) => a.place - b.place || (a.id < b.id ? -1 : 1));
  const todo: Todo = { add: [], stop: [], collect: [], letGo: [], order: null, records: [] };
  /** Taken by another computer, which goes on speaking for it: two that both did would answer each other for ever. */
  const elsewhere = (r: ImportRecord) => !!r.last && r.last.computer.id !== id && !before.includes(r.last.computer.id);

  // Without an AI chosen nothing can finish, so a link waits here until setup is done.
  if (helper.ai.choice) todo.add = wanted.filter((r) => !jobs.has(r.id) && !elsewhere(r)).map((r) => ({ id: r.id, link: r.link, had: !!r.last }));

  let end = Math.max(0, ...wanted.map((r) => r.place));
  for (const j of helper.jobs) {
    const r = records.get(j.id);
    if (r?.ended === 'stored' && j.state === 'ready') todo.letGo.push(j.id);
    else if (r?.ended) todo.stop.push(j.id);
    else {
      if (j.state === 'ready') todo.collect.push(j.id);
      if (r && elsewhere(r)) continue;
      const video = j.video ?? r?.video;
      if (r?.last?.state === j.state && r.last.computer.id === id && !!r.video === !!video) continue;
      // A lesson only the helper knows was added in a browser whose library is gone, or not here yet. It is kept, last in
      // line, and undated: whatever someone did with it on another device stands.
      const base: ImportRecord = r ?? { id: j.id, link: j.link, place: ++end, updatedAt: 0 };
      todo.records.push({ ...base, ...(video ? { video } : {}), last: { state: j.state, computer: { id, name }, at: Math.max(now, (r?.last?.at ?? 0) + 1) } });
    }
  }

  const waiting = helper.jobs.filter((j) => j.state === 'queued' && records.has(j.id) && !records.get(j.id)?.ended).map((j) => j.id);
  const line = wanted.map((r) => r.id).filter((w) => waiting.includes(w));
  if (line.some((w, i) => w !== waiting[i])) todo.order = line;
  return todo;
}
