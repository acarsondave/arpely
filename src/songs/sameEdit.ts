import type { SavedSong } from '../store/db';

/** Fields in name order, however the copy was put together. */
const ordered = (_key: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);

/** Whether two copies are one edit. The time alone can't say: two devices may date different edits the same. */
export const sameEdit = (a: SavedSong, b: SavedSong) => a === b || (a.updatedAt === b.updatedAt && JSON.stringify(a, ordered) === JSON.stringify(b, ordered));
