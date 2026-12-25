import { useSyncExternalStore } from 'react';
import { rereads, type Prefs } from '../store/db';
import { getPref, setPref } from '../store/prefs';

/**
 * One pref held in memory for every screen that shows it (Settings, the setup menu, the reminder clock).
 * The stored value is read once, on first use; a save updates the screens at once and returns the
 * storage promise so the caller can say when it didn't stick. A save that fails puts the stored value
 * back on screen, and the first read never overwrites a save made while it was on its way.
 */
export function prefStore<K extends keyof Prefs>(key: K, fallback: Prefs[K], clean: (v: Prefs[K]) => Prefs[K] = (v) => v) {
  let value = fallback;
  /** What storage holds, as far as this tab knows: what a failed save falls back to. */
  let stored = fallback;
  /** Saves still on their way to storage; the first read only fills the screen when there are none. */
  let saving = 0;
  /** Numbers each save, so only the latest one's failure rolls the screen back. */
  let latest = 0;
  /** A save has landed, so the first read (queued before it) is older than storage. */
  let wrote = false;
  /** Why the stored value couldn't be read; the screen shows the fresh-install value and says so. */
  let readError: unknown = null;
  /** The first read has answered (or failed): until then the value on screen is only the fallback. */
  let known = false;
  const isKnown = () => known;
  let read: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((l) => l());
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  const load = () =>
    (read ??= getPref(key).then(
      (v) => {
        if (v === undefined || wrote) return;
        stored = clean(v);
        if (saving) return;
        value = stored;
        changed();
      },
      (err: unknown) => {
        if (wrote) return;
        readError = err;
        changed();
      },
    ).finally(() => {
      known = true;
      changed();
    }));
  // Sync or an import changed records: read again, unless a save here is newer than what this read finds.
  rereads.add(() => {
    if (!read) return;
    const before = latest;
    getPref(key).then(
      (v) => {
        if (latest !== before) return;
        const next = v === undefined ? fallback : clean(v);
        // Unchanged keeps its reference, so a sync landing mid-drill doesn't restart anything built from it.
        if (JSON.stringify(next) === JSON.stringify(stored)) return;
        stored = next;
        if (saving) return;
        value = stored;
        changed();
      },
      (err: unknown) => console.error('Could not re-read a setting', key, err),
    );
  });
  return {
    use(): Prefs[K] {
      void load();
      return useSyncExternalStore(subscribe, () => value);
    },
    /** The read failure, until a save proves storage works again. */
    useReadError: (): unknown => useSyncExternalStore(subscribe, () => readError),
    /** False until the first read answers, for callers that must not act on the fallback. */
    useKnown(): boolean {
      void load();
      return useSyncExternalStore(subscribe, isKnown);
    },
    isKnown,
    get: () => value,
    /** For code outside React that follows the value (the coach's voice). */
    subscribe,
    /** The stored value, once read (the fresh-install value when it can't be). */
    ready: () => load().then(() => value),
    set(next: Prefs[K]): Promise<void> {
      const mine = ++latest;
      saving++;
      value = next;
      changed();
      return setPref(key, next).then(
        () => {
          saving--;
          wrote = true;
          stored = next;
          readError = null;
          // A newer save failed and rolled back to what storage held then; this one has landed since.
          if (!saving) value = stored;
          changed();
        },
        (err: unknown) => {
          saving--;
          // An older save failing must not undo a newer choice that is still on screen.
          if (mine === latest) {
            value = stored;
            changed();
          }
          throw err;
        },
      );
    },
  };
}
