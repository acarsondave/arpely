import { useSyncExternalStore } from 'react';
import { storageSentence } from '../store/db';
import { getPref, setPref } from '../store/prefs';
import { REF_DEFAULT, REF_MAX, REF_MIN, type Headstock, type Units } from './tuning';
import { STANDARD, tuningNamed, type Tuning } from '../audio/tunings';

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

export function useTunerPrefs(): Snapshot {
  read ??= readTunerPrefs().then(set, (err: unknown) => set({ note: storageSentence(err) }));
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snap,
  );
}

/** The choice applies at once; a refused save keeps it for this visit and says why. */
const save = (p: Promise<void>) =>
  p.then(
    () => set({ note: null }),
    (err: unknown) => set({ note: storageSentence(err) }),
  );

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
