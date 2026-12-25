/* Strum patterns made in Settings. They sit beside the built-ins: a pattern task whose name (or block
   name) matches one drills it, the same way a built-in is picked. */
import { BUILT_IN, parseStrum, type StrumPattern } from '../audio/pattern';
import { prefStore } from './prefStore';

type Saved = { name: string; strum: string }[];

/** Longest pattern name: a task block's name, which is what picks the pattern, holds 40. */
export const NAME_MAX = 40;

/** Drops anything storage hands back that isn't a readable pattern, so one bad record can't break the list. */
const clean = (v: Saved): Saved =>
  Array.isArray(v)
    ? v.filter((p) => {
        try {
          return typeof p?.name === 'string' && p.name.trim() !== '' && typeof p.strum === 'string' && !!parseStrum(p.name, p.strum);
        } catch {
          return false;
        }
      })
    : [];

const store = prefStore('strumPatterns', [], clean);

const parsed = new WeakMap<Saved, readonly StrumPattern[]>();
const toPatterns = (v: Saved) => {
  let out = parsed.get(v);
  if (!out) {
    out = v.map((p) => parseStrum(p.name, p.strum));
    parsed.set(v, out);
  }
  return out;
};

/** The saved patterns, oldest first. Same array until one is added or deleted. */
export const useSavedPatterns = (): readonly StrumPattern[] => toPatterns(store.use());

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Whether a built-in or saved pattern already has this name (case and spaces aside). */
export const nameTaken = (name: string) => [...BUILT_IN, ...toPatterns(store.get())].some((p) => same(p.name, name));

/** What stops a new pattern being saved, said in a few words; null when it can be. */
export function patternProblem(name: string, strum: string): string | null {
  if (!name.trim()) return 'Name it';
  if (nameTaken(name)) return `“${name.trim()}” is taken`;
  if (!/[DU]/.test(strum)) return 'Add at least one strum';
  return null;
}

/** The saved patterns once storage has been read. */
export const savedPatterns = () => store.ready().then(toPatterns);

/** Saves a new pattern; rejects with what is wrong, or when storage refuses it. Waits for the stored list so it never writes over it. */
export async function addPattern(name: string, strum: string): Promise<void> {
  await store.ready();
  const problem = patternProblem(name, strum);
  if (problem) throw new Error(problem);
  parseStrum(name, strum);
  return store.set([...store.get(), { name: name.trim(), strum }]);
}

/** Undo found the deleted pattern's name in use by one made since. */
export class NameTakenError extends Error {}

/** A deleted pattern and where it sat in the list, so Undo puts it back in place. */
export type Removed = { entry: Saved[number]; at: number };

/** Deletes a saved pattern; resolves with what Undo needs, or null when no pattern had that name. */
export async function removePattern(name: string): Promise<Removed | null> {
  await store.ready();
  const list = store.get();
  const at = list.findIndex((p) => same(p.name, name));
  const entry = list[at];
  if (!entry) return null;
  await store.set(list.filter((_, i) => i !== at));
  return { entry, at };
}

/** Puts a deleted pattern back where it was; refuses if a pattern made since has taken its name. */
export async function restorePattern({ entry, at }: Removed): Promise<void> {
  await store.ready();
  if (nameTaken(entry.name)) throw new NameTakenError(`“${entry.name}” is taken`);
  const list = [...store.get()];
  list.splice(Math.min(at, list.length), 0, entry);
  return store.set(list);
}
