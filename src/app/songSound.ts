import { prefStore } from './prefStore';

/** The app's own guitar playing a song's chart: on unless turned off by the song screen's speaker button. */
export const songSound = prefStore('songSound', true, (v) => v !== false);
