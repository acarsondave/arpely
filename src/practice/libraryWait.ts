import { useState } from 'react';
import type { library } from '../store/library';

type Status = ReturnType<typeof library.get>['status'];

/** Drills that start on a stored level, or keep a best over it. With `byEar` false the last three run as plain timers. */
const STORED = new Set(['chordtype', 'nextchord', 'finder', 'ear']);
const STORED_BY_EAR = new Set(['scales', 'spider', 'playback']);

/**
 * Whether the drill must wait for the library. None starts before the first read settles: a best score landing mid-drill
 * would push the answers down. A read that failed and runs again leaves a running drill up, except one on a stored
 * level: that goes back to it, or the default it began on would be saved over it.
 */
export function useLibraryWait(status: Status, drill: string | undefined, byEar: boolean): boolean {
  const [read, setRead] = useState(status !== 'loading');
  if (!read && status !== 'loading') setRead(true);
  if (status !== 'loading') return false;
  return !read || (drill !== undefined && (STORED.has(drill) || (byEar && STORED_BY_EAR.has(drill))));
}
