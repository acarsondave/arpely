import { capoOf } from '../audio/tunings';
import { prefStore } from './prefStore';

/** The capo on the guitar in hand, from Quick Setup and Settings. */
export const capoPref = prefStore('capo', 0, capoOf);
