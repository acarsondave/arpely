/*
 * Features that ship hidden until they are proven. `?flags=tabs` in the address turns one on for this
 * browser and `?flags=-tabs` turns it off; the choice is kept, so the link only needs opening once.
 * Read once at start: a flag changes which screens exist, not something to flip mid-session.
 */

/** `tabs`: a song's Chords/Tab switch and its tab editor. `import`: songs from a lesson video, through the helper on the reader's computer. */
const FLAGS = ['tabs', 'import'] as const;
export type Flag = (typeof FLAGS)[number];

const KEY = 'arpely.flags';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** The flags on, after applying any `flags` parameter in `search` and saving the result. */
export function readFlags(search: string, store: Storage | null): Set<Flag> {
  const known = (x: string): x is Flag => (FLAGS as readonly string[]).includes(x);
  const on = new Set((store?.getItem(KEY) ?? '').split(',').filter(known));
  const asked = new URLSearchParams(search).get('flags');
  if (asked === null) return on;
  for (const raw of asked.split(',')) {
    const off = raw.startsWith('-');
    const name = off ? raw.slice(1) : raw;
    if (!known(name)) continue;
    if (off) on.delete(name);
    else on.add(name);
  }
  store?.setItem(KEY, [...on].join(','));
  return on;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Some private windows throw on access: flags are simply off there.
    return null;
  }
}

// Read at first use rather than at import: a fixture sets the address (and its flags) after the app loads.
let flags: Set<Flag> | null = null;

export const flagOn = (f: Flag) => (flags ??= typeof location === 'undefined' ? new Set<Flag>() : readFlags(location.search, storage())).has(f);
