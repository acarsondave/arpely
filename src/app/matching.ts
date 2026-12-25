import type { Matching } from '../store/prefTypes';
import { prefStore } from './prefStore';

const MODES: readonly Matching[] = ['standard', 'strict'];

/** Which strums of the right chord a drill counts (Settings, Matching). */
export const matching = prefStore('matching', 'standard', (v) => MODES.find((m) => m === v) ?? 'standard');
