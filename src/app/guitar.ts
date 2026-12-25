import type { GuitarKind } from '../store/db';
import { prefStore } from './prefStore';

export const GUITARS: readonly { value: GuitarKind; label: string }[] = [
  { value: 'acoustic', label: 'Acoustic' },
  { value: 'nylon', label: 'Nylon' },
  { value: 'electric', label: 'Electric' },
];

/** The guitar in hand, from Quick Setup. Anything stored that isn't a known kind reads as acoustic. */
export const guitarKind = prefStore('guitar', 'acoustic', (v) => GUITARS.find((g) => g.value === v)?.value ?? 'acoustic');
