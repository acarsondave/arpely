import { libraryHandedOver, libraryOwner } from '../account/deviceOwner';
import { allImports, noteProgress, storeReading } from '../plan/imports';
import { ReadingError } from '../plan/reading';
import { failureOf, StorageError, type StorageFailure } from '../store/tx';
import type { HelperState, Job } from './helperTypes';
import { ask, find, fitOf, HelperSaid, known, NoHelper, type Fit } from './link';
import { reconcile } from './reconcile';

/* One round with the helper: hear how far it is, bring the two lists into step, and take in what is finished. */

export type Ready = {
  reach: 'ready';
  /** Whose lessons these are. */
  me: string;
  state: HelperState;
  computer: { id: string; name: string };
  /** Lessons that can't be handed over, or taken in by this version. */
  damaged: ReadonlySet<string>;
  /** Why this browser couldn't store what the helper said or finished. The helper keeps it, and the next round tries again. */
  unsaved: StorageFailure | null;
};
export type Round = { reach: 'absent' | Exclude<Fit, 'ready'> } | Ready;

const damaged = new Set<string>();
const failures = new Map<string, number>();
const TRIES = 10;
/** Does one thing for one lesson. One the helper can't do it for must not keep the others waiting: after a few tries it is left until the next visit. */
async function each(id: string, run: () => Promise<unknown>) {
  if (damaged.has(id)) return;
  try {
    await run();
    failures.delete(id);
  } catch (err) {
    if (!(err instanceof ReadingError || (err instanceof HelperSaid && err.code !== 'unpaired'))) throw err;
    const tries = (failures.get(id) ?? 0) + 1;
    failures.set(id, tries);
    if (err instanceof ReadingError || tries >= TRIES) damaged.add(id);
    console.error('Imports: the helper and Arpely can’t agree on a lesson', id, err);
  }
}

/** Whether it could be done: false when the helper doesn't have the lesson, or not in a state for this. */
async function could(run: Promise<unknown>): Promise<boolean> {
  try {
    await run;
    return true;
  } catch (err) {
    if (err instanceof HelperSaid && err.code === 'unknown') return false;
    throw err;
  }
}

/** `null`: someone else signed in while it was under way, so what was heard is not theirs and nothing more is done with it. */
export async function round(ms?: number): Promise<Round | null> {
  const hello = await find(ms);
  if (!hello) return { reach: 'absent' };
  const fit = fitOf(hello);
  if (fit !== 'ready') return { reach: fit };
  const { me, was } = libraryOwner();
  const ours = () => libraryOwner().me === me;
  const { computer } = hello;
  const whose = `owner=${encodeURIComponent(me)}`;

  const hear = async () => {
    const state = await ask<HelperState | null>('GET', `state?${whose}`);
    if (!Array.isArray(state?.jobs) || !state.ai || state.jobs.some((j) => !(j as Job | null)?.id)) throw new HelperSaid('broken');
    // One lesson with something missing must not take the page down with it.
    const jobs = (state.jobs as Partial<Job>[]).map((j) => ({ ...j, workedSeconds: j.workedSeconds ?? 0, steps: j.steps ?? [], found: j.found ?? {} }) as Job);
    return { ...state, jobs };
  };
  /** Stored first, told after: a page closed between the two finds the lesson offered again, and recognises it. */
  const collect = async (id: string) => {
    const reading = await ask('GET', `jobs/${id}/reading?${whose}`);
    if ((await storeReading(reading, ours)) !== null) await ask('POST', `jobs/${id}/stored`, { owner: me });
  };
  /** One it had before was removed and put back: it still has the finished steps, or the reading they had already become. */
  const add = async ({ id, link, had }: { id: string; link: string; had: boolean }) => {
    if (had && ((await could(ask('POST', `jobs/${id}/restore`, { owner: me }))) || (await could(collect(id))))) return;
    await ask('POST', 'jobs', { owner: me, jobs: [{ id, link }] });
  };

  try {
    let unsaved: StorageFailure | null = null;
    /** A full browser must not hide how far the lessons are. */
    const store = async (run: () => Promise<unknown>) => {
      try {
        await run();
      } catch (err) {
        // A write can also be turned down on the spot, before the store has put it in its own terms.
        const why = err instanceof StorageError ? err.failure : failureOf(err);
        if (!(err instanceof StorageError) && why !== 'quota') throw err;
        unsaved = why;
        console.error('Imports: this browser could not store what the helper said', err);
      }
    };
    // The first sign-in here takes the signed-out library's lessons with it, as it does the practice.
    if (was) {
      await ask('POST', 'take', { from: was, to: me });
      libraryHandedOver();
    }
    let state = await hear();
    const records = await allImports();
    if (!ours()) return null;
    const { add: missing, stop, collect: read, letGo, order, records: news } = reconcile(records, state, { ...computer, before: known().before }, Date.now());
    await store(() => noteProgress(news, ours));
    for (const lesson of missing) await each(lesson.id, () => store(() => add(lesson)));
    for (const id of stop) await each(id, () => ask('DELETE', `jobs/${id}?${whose}`));
    for (const id of letGo) await each(id, () => ask('POST', `jobs/${id}/stored`, { owner: me }));
    if (order) await each('order', () => ask('PUT', 'order', { owner: me, ids: order }));
    for (const id of read) await each(id, () => store(() => collect(id)));
    if (missing.length || stop.length || letGo.length || order || read.length) state = await hear();
    return ours() ? { reach: 'ready', me, state, computer, damaged, unsaved } : null;
  } catch (err) {
    if (err instanceof HelperSaid && err.code === 'unpaired') return { reach: 'unpaired' };
    if (err instanceof HelperSaid) console.error('Imports: the helper gave an answer that makes no sense', err);
    else if (!(err instanceof NoHelper)) throw err;
    return { reach: 'absent' };
  }
}
