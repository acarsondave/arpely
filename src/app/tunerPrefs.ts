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

const load = () => (read ??= readTunerPrefs().then(set, (err: unknown) => set({ note: storageSentence(err) })));

/** The settings outside React, once read: the ones on screen, so a drill hears the tuning it names. */
export const tunerPrefs = (): Promise<Snapshot> => load().then(() => snap);

/** Counts the choices made here: one made while a re-read is on its way is newer than what it finds. */
let choices = 0;
// Sync or an import changed records. A choice storage refused stays for this visit.
rereads.add(() => {
  if (!read) return;
  const before = choices;
  readTunerPrefs().then(
    (next) => before === choices && !snap.note && set(next),
    (err: unknown) => console.error('Could not re-read the tuner settings', err),
  );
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
const save = (p: Promise<void>) => {
  choices++;
  return p.then(
    () => set({ note: null }),
    (err: unknown) => set({ note: storageSentence(err) }),
  );
};

export function chooseTuning(t: Tuning) {
  set({ tuning: t });
  void save(setPref('tuning', t.name));
}

export function chooseRef(hz: number) {
  set({ refHz: hz });
  void save(setPref('refHz', hz));
}

export function chooseUnits(units: Units) {
  set({ units });
  void save(setPref('tunerPrecise', units === 'cents'));
}

export function chooseHeadstock(headstock: Headstock) {
  set({ headstock });
  void save(setPref('tunerHeadstock', headstock));
}
