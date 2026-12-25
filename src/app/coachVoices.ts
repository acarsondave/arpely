import { useSyncExternalStore } from 'react';
import published from '../audio/coachVoices.json';
import { held } from './network';
import { prefStore } from './prefStore';
import { cacheOf, claimSaved, dropUnused, isFull, noteFull, PREFIX, save, wasFull, type Published } from './voiceFiles';

/**
 * The coach's voices. One ships with the app (the background fill saves it); the others are
 * saved only when the player picks one in Settings, into a cache of their own that outlives app updates.
 * A chosen voice that isn't saved (yet, or any more) never plays: sessions use the app's voice instead.
 */

const LIST: Record<string, Published> = published.voices;

/** The voice that ships with the app (set in coachVoices.json, which the precache reads too): voice 2.
    Until its set is published the coach stays quiet and sessions time on the stand-in. */
const DEFAULT_VOICE: string = published.default;
/** Names for the voices, and the order the picker lists them in; a voice without one comes last, by its id. */
const NAMES: Record<string, string> = { v2: 'June', v8: 'Ivy', v12: 'Nora', v10: 'Owen', v13: 'Theo' };
const ORDER = Object.keys(NAMES);
const rank = (id: string) => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);
export const VOICES = Object.entries(LIST)
  .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
  .map(([id, v]) => ({ id, name: NAMES[id] ?? id, ...v }));

export const coachVoiceId = prefStore('coachVoiceId', DEFAULT_VOICE, (v) => (v in LIST ? v : DEFAULT_VOICE));

export type VoiceState =
  | { status: 'app' }
  | { status: 'none' }
  | { status: 'saving'; got: number; of: number }
  | { status: 'saved' }
  /** offline: no connection; full: storage refused a file; failed: a file wouldn't download. */
  | { status: 'error'; why: 'offline' | 'full' | 'failed' };

let states: Record<string, VoiceState> = Object.fromEntries(VOICES.map((v) => [v.id, v.id === DEFAULT_VOICE ? { status: 'app' } : { status: 'none' }]));
const listeners = new Set<() => void>();
function put(id: string, state: VoiceState) {
  states = { ...states, [id]: state };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useVoiceStates = () => useSyncExternalStore(subscribe, () => states);

const hasCaches = () => typeof caches !== 'undefined';
/** Voices published again since this device saved them, with the folder saved here: used until the new one is complete. */
const older = new Map<string, string>();

/** The id of the voice sessions speak in: the chosen one once it's saved, else the app's. */
function inUse() {
  const id = coachVoiceId.get();
  const s = states[id]?.status;
  return s === 'saved' || s === 'app' ? id : DEFAULT_VOICE;
}
/** The voice sessions speak in (none while the app's is unpublished). */
export function activeVoice(): Published | undefined {
  const id = inUse();
  const v = LIST[id];
  const dir = older.get(id);
  return v && dir ? { ...v, dir } : v;
}
/** The folder a voice's sample plays from: the current one, or offline the older copy this device holds. */
export const sampleDir = (v: Published & { id: string }) => (navigator.onLine ? v.dir : (older.get(v.id) ?? v.dir));
/** Calls back when the active voice may have changed: a pick, a save finishing, a removal. */
export function onVoiceChange(l: () => void) {
  const off = [subscribe(l), coachVoiceId.subscribe(l)];
  return () => off.forEach((f) => f());
}

/**
 * Reads which voices this device has saved, and drops the caches neither a voice nor another open tab needs.
 * A voice published again since it was saved keeps its old copy in use; `renew` fetches the new one, and the
 * next launch switches to it.
 */
async function check() {
  if (!hasCaches()) return;
  const names = (await caches.keys()).filter((n) => n.startsWith(PREFIX));
  const keep = new Set(VOICES.map(cacheOf));
  for (const v of VOICES) {
    if (v.id === DEFAULT_VOICE || states[v.id]?.status === 'saving') continue;
    if (await claimSaved(v)) {
      put(v.id, { status: 'saved' });
      continue;
    }
    // Newest first: the browser lists caches in the order they were made.
    for (const name of [...names].reverse()) {
      const dir = name.slice(PREFIX.length);
      if (!dir.startsWith(`${v.id}.`) || dir === v.dir || !(await claimSaved({ ...v, dir }))) continue;
      keep.add(name);
      older.set(v.id, dir);
      put(v.id, { status: 'saved' });
      break;
    }
  }
  for (const name of names) if (!keep.has(name)) await dropUnused(name);
}

/**
 * Saves the new copy of each voice held in an older one, quietly; not on Data Saver or 2G. One that stops carries on
 * at the next launch, unless the phone was too full for both copies: then the older one stays.
 */
async function renew() {
  for (const v of VOICES) {
    const dir = older.get(v.id);
    if (!dir || held()) continue;
    // Stops when the voice is removed or the network turns metered; what came is kept for next time.
    try {
      if (await wasFull(dir, v)) continue;
      await save(v, () => older.has(v.id) && !held());
    } catch (err) {
      console.warn('Coach voice: the newer copy was not saved, so the older one stays.', err);
      if (isFull(err) && older.has(v.id)) await noteFull(dir, v).catch((e: unknown) => console.warn('Coach voice: could not note the full phone, so the next launch tries again.', e));
    }
  }
}

/** The choice and the saved voices have been read (or couldn't be): until then the voice in use isn't known. */
let checked = false;
export const isChecked = () => checked;
/** For the coached intro: its first line waits for this, so a voice found saved can't take over mid-session. */
export const useVoicesChecked = () => useSyncExternalStore(subscribe, isChecked);
/** The id of the voice in use, for Settings; null until the saved voices are read, so it never names one and then another. */
export const useVoiceInUse = () => useSyncExternalStore(onVoiceChange, () => (checked ? inUse() : null));
if (typeof window !== 'undefined') {
  Promise.all([coachVoiceId.ready(), check()])
    .catch((err: unknown) => console.warn('Coach voice: could not read the saved voices, so sessions use the app’s voice.', err))
    .finally(() => {
      checked = true;
      listeners.forEach((l) => l());
      void renew();
    });
}

/** The voice the player last asked to save: it becomes the chosen voice when its save finishes. */
let wanted: string | null = null;
/** Removals still deleting their cache: a save of the same voice waits, so it can't land in a cache on its way out. */
const removing = new Map<string, Promise<unknown>>();

/**
 * Picks a voice. A saved one (or the app's) is chosen at once; one that isn't is saved first, file by file into
 * its own cache with progress, and chosen when complete. Files kept from an earlier, interrupted save are reused.
 */
export async function chooseVoice(id: string): Promise<void> {
  const v = LIST[id];
  const s = states[id];
  if (!v || !s) return;
  if (s.status === 'app' || s.status === 'saved') {
    wanted = null;
    return coachVoiceId.set(id);
  }
  wanted = id;
  if (s.status === 'saving') return;
  if (!hasCaches()) return put(id, { status: 'error', why: 'failed' });
  if (!navigator.onLine) return put(id, { status: 'error', why: 'offline' });
  put(id, { status: 'saving', got: 0, of: v.bytes });
  try {
    await removing.get(id);
    await save(v, (got) => {
      put(id, { status: 'saving', got: Math.min(got, v.bytes), of: v.bytes });
      return true;
    });
    if (!(await claimSaved(v))) throw new Error(`${v.dir}: deleted while it was saving`);
  } catch (err) {
    console.warn('Coach voice: saving the voice stopped.', err);
    if (wanted === id) wanted = null;
    put(id, { status: 'error', why: isFull(err) ? 'full' : navigator.onLine ? 'failed' : 'offline' });
    return;
  }
  put(id, { status: 'saved' });
  if (wanted !== id) return;
  wanted = null;
  await coachVoiceId.set(id);
}

/**
 * Deletes a saved voice from this device. The app's voice stays, and one still saving can't be removed. Sessions
 * switch to the app's voice at once; the choice moves to it too, so the picker never ticks a voice that's gone.
 */
export async function removeVoice(id: string): Promise<void> {
  const v = LIST[id];
  const s = states[id]?.status;
  if (!v || s === 'app' || s === 'saving' || !hasCaches()) return;
  if (wanted === id) wanted = null;
  older.delete(id);
  put(id, { status: 'none' });
  // Every copy, including one another tab kept: left behind, the next launch would find the voice saved again.
  const copies = caches.keys().then((names) => names.filter((n) => n.startsWith(`${PREFIX}${id}.`)));
  const gone = copies.then((names) => Promise.all(names.map((n) => caches.delete(n)))).finally(() => removing.get(id) === gone && removing.delete(id));
  removing.set(id, gone);
  try {
    await gone;
  } finally {
    if (coachVoiceId.get() === id) await coachVoiceId.set(DEFAULT_VOICE);
  }
}

/** Megabytes to one decimal, for the picker's size and progress. */
export const mb = (bytes: number) => (bytes / 1_000_000).toFixed(1);
