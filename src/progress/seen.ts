import type { AwardId } from './awards';

/*
 * Which earned awards the player has already opened, so a new one can wear a "New" chip and play its
 * unlock once. Kept on this device only: it is a display nicety, and losing it just replays an unlock.
 */
const KEY = 'arpely.awardsSeen';

/** Awards earned before the medals shipped count as seen, so long-time players aren't met by a wall of "New". */
export const MEDALS_SHIPPED = '2026-12-15';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** The awards already seen. The first read on a device seeds it with awards earned before the release. */
export function readSeen(store: Storage | null, earned: { id: AwardId; on: string | null }[]): Set<AwardId> {
  const raw = read(store);
  if (raw !== null) return new Set(raw.split(',').filter(Boolean) as AwardId[]);
  const seen = new Set(earned.filter((a) => a.on !== null && a.on < MEDALS_SHIPPED).map((a) => a.id));
  saveSeen(store, seen);
  return seen;
}

/** Best effort: a full or blocked store only means the unlock may play again. */
export function saveSeen(store: Storage | null, seen: Set<AwardId>) {
  try {
    store?.setItem(KEY, [...seen].join(','));
  } catch {
    // Quota or private mode: keep the in-memory set; nothing else depends on this.
  }
}

function read(store: Storage | null) {
  try {
    return store?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
}

/** localStorage when the browser allows it (Safari private mode and blocked storage throw). */
export function deviceStore(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
