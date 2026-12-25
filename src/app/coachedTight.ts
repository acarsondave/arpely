import { PRACTICE_TASKS, PAIR, coached, sixth } from './coachedFixtures';
import { PATTERN, PATTERN_RESULTS, SCALES_TASK, TIMING, TIMING_RESULTS, patternCase, timingCase } from './drillFixtures';
import { LIVE_MIC, type Fixture } from './fixtureDays';
import { known } from './known';

/** `of` heard inside the session: its take, and the days behind it for a last and a best. */
const heard = (session: Fixture, of: Fixture): Fixture => ({ ...session, mic: of.mic, days: of.days });

/** A coached session where a sideways phone is tightest: the mic tip up, the camera rolling, a rest before a pair with a note, a result at its fullest. */
export const COACHED_TIGHT: Record<string, (now: Date) => Fixture> = {
  tip: (now) => ({ ...sixth(now, PAIR), tipSeen: false, mic: { ...LIVE_MIC, permission: 'prompt' } }),
  rec: (now) => ({ ...sixth(now, SCALES_TASK), film: 'on', filmEvery: true, camera: 'live' }),
  rest: (now) => coached(now, 6, PRACTICE_TASKS.map((x) => (x.id === 't6' ? PAIR : x))),
  strummed: (now) => heard(sixth(now, TIMING), timingCase(now, known(TIMING_RESULTS, 'best'))),
  quietups: (now) => heard(sixth(now, PATTERN), patternCase(now, known(PATTERN_RESULTS, 'quiet'))),
};
