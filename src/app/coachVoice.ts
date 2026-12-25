import { prefStore } from './prefStore';

/** The coach's spoken cues in coached sessions: on unless turned off in Settings or by the session's speaker button. */
export const coachVoice = prefStore('coachVoice', true, (v) => v !== false);
