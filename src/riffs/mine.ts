import { useSyncExternalStore } from 'react';
import { rereads, type UserRiff } from '../store/db';
import { appDb } from '../store/prefs';
import { beatIn } from './count';
import { STARTER_RIFFS, starterById, withStored } from './starters';

/*
 * The riffs, read once and written through (the same shape as the Songs tab's own songs): the ready-made ones, each
 * with this player's edit or progress laid over it under the same id, and the player's own.
 */

type Mine = { status: 'loading' | 'ready' | 'failed'; byId: ReadonlyMap<string, UserRiff>; /** The player's own. */ riffs: readonly UserRiff[]; /** The ready-made ones, easiest first. */ starters: readonly UserRiff[]; error: unknown };
let state: Mine = { status: 'loading', byId: new Map(), riffs: [], starters: STARTER_RIFFS, error: null };
/** What this player has saved: `byId` without the ready-made riffs they never touched. */
let stored: ReadonlyMap<string, UserRiff> = new Map();
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Whether a stored record is one this version can drill; anything else stays stored, unshown. */
function readable(x: unknown): x is UserRiff {
  const r = x as Partial<UserRiff> | null;
  return !!r && typeof r.id === 'string' && typeof r.name === 'string' && typeof r.bpm === 'number' && typeof r.slots === 'number' && typeof r.bar === 'number' && typeof r.speed === 'number' && Array.isArray(r.notes);
}

/** A stored riff at the tempo its player was shown (`tempo` in store/db.ts), whichever version of the app wrote it last. */
export function atShownTempo(r: UserRiff): UserRiff {
  if (r.songId) return r;
  const beat = beatIn(r);
  const tempo = r.tempo ?? r.bpm;
  return { ...r, beat, tempo, bpm: tempo * beat };
}

function set(all: ReadonlyMap<string, UserRiff>) {
  stored = all;
  const starters = STARTER_RIFFS.map((r) => withStored(r, stored.get(r.id)));
  // Last played or edited first: the riff in hand is the one looked for.
  const riffs = [...stored.values()].filter((r) => !starterById(r.id)).sort((a, b) => Math.max(b.updatedAt, b.playedAt ?? 0) - Math.max(a.updatedAt, a.playedAt ?? 0));
  state = { status: 'ready', byId: new Map([...stored, ...starters.map((r) => [r.id, r] as const)]), riffs, starters, error: null };
  listeners.forEach((l) => l());
}

function load() {
  loading ??= appDb()
    .then((db) => db.getAll('riffs'))
    .then(
      (all) => set(new Map(all.filter(readable).map((r) => [r.id, atShownTempo(r)]))),
      (error: unknown) => {
        loading = null;
        state = { ...state, status: 'failed', error };
        listeners.forEach((l) => l());
      },
    );
}

rereads.add(() => {
  loading = null;
  load();
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  load();
  return () => listeners.delete(l);
};

export const useMyRiffs = () => useSyncExternalStore(subscribe, () => state);

/** Saves first and shows after, so a failed write leaves the screens on what is stored. Throws StorageError. */
export async function saveRiff(r: UserRiff) {
  const db = await appDb();
  await db.put('riffs', r.id, r);
  set(new Map(stored).set(r.id, r));
}
