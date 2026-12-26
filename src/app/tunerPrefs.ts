import { useSyncExternalStore } from 'react';
import { rereads, storageSentence } from '../store/db';
import { getPref, setPref } from '../store/prefs';
import { REF_DEFAULT, REF_MAX, REF_MIN, STANDARD, tuningNamed, type Tuning } from '../audio/tunings';
import type { Headstock, Units } from '../tuner/tuning';

/* The tuner's settings are read by the page subtitle, the tuner body and onboarding, so they live in one small store. */
type Snapshot = { tuning: Tuning; refHz: number; units: Units; headstock: Headstock; note: string | null };
let snap: Snapshot = { tuning: STANDARD, refHz: REF_DEFAULT, units: 'tenths', headstock: '3+3', note: null };
let read: Promise<void> | null = null;
const listeners = new Set<() => void>();
const set = (next: Partial<Snapshot>) => {
  snap = { ...snap, ...next };
  listeners.forEach((l) => l());
};

/** Stored settings, each checked: anything unknown reads as its default. */
export const readTunerPrefs = () =>
  Promise.all([getPref('tuning'), getPref('refHz'), getPref('tunerPrecise'), getPref('tunerHeadstock')]).then(([t, hz, precise, head]) => ({
    tuning: tuningNamed(t),
    refHz: typeof hz === 'number' && hz >= REF_MIN && hz <= REF_MAX ? hz : REF_DEFAULT,
    units: precise === true ? ('cents' as const) : ('tenths' as const),
    headstock: head === 'inline' ? ('inline' as const) : ('3+3' as const),
  }));

/** Choices not in storage yet, or refused by it: they stay on screen for this visit, over anything a read finds. */
let kept: Partial<Snapshot> = {};
const reread = () => readTunerPrefs().then((found) => set({ ...found, ...kept, ...(Object.keys(kept).length ? {} : { note: null }) }));
const load = () => (read ??= reread().catch((err: unknown) => set({ note: storageSentence(err) })));

/** The settings outside React, once read: the ones on screen, so a drill hears the tuning it names. */
export const tunerPrefs = (): Promise<Snapshot> => load().then(() => snap);

// Sync or an import changed records.
rereads.add(() => {
  if (read) reread().catch((err: unknown) => console.error('Could not re-read the tuner settings', err));
});

export function useTunerPrefs(): Snapshot {
  void load();
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snap,
  );
}

/** The choice applies at once; a refused save keeps it for this visit and says why. */
const choose = <K extends 'tuning' | 'refHz' | 'units' | 'headstock'>(key: K, value: Snapshot[K], save: () => Promise<void>) => {
  const mine = { [key]: value } as Pick<Snapshot, K>;
  kept = { ...kept, ...mine };
  set(mine);
  void save().then(
    () => {
      if (kept[key] === value) kept = Object.fromEntries(Object.entries(kept).filter(([k]) => k !== key));
      if (!Object.keys(kept).length) set({ note: null });
    },
    (err: unknown) => set({ note: storageSentence(err) }),
  );
};

export const chooseTuning = (t: Tuning) => choose('tuning', t, () => setPref('tuning', t.name));
export const chooseRef = (hz: number) => choose('refHz', hz, () => setPref('refHz', hz));
export const chooseUnits = (units: Units) => choose('units', units, () => setPref('tunerPrecise', units === 'cents'));
export const chooseHeadstock = (headstock: Headstock) => choose('headstock', headstock, () => setPref('tunerHeadstock', headstock));
