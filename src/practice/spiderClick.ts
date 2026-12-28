import { useRiffClock } from '../audio/riffClock';
import { BAR, type Run } from '../drills/spider';

/** Two riff slots to a quarter: the clock counts slots, the click sounds every other one. */
const SLOTS_PER_CLICK = 2;

/**
 * Spider's click: a quarter to each note, the string's first accented. A bar of count-in leads into the set
 * tempo (and back in after a pause), unless the coach has just counted; a ramp step or a hand-set − / + retunes the click where it stands.
 * `beat` is the click within the bar, for the metronome's dots.
 */
export function useSpiderClick(run: Run, on: boolean, epoch: number) {
  const ramped = run.steps.length > 1;
  const clock = useRiffClock(
    on,
    { slotSec: 60 / run.tempo / SLOTS_PER_CLICK, span: [0, SLOTS_PER_CLICK * BAR], clickEvery: SLOTS_PER_CLICK, bar: SLOTS_PER_CLICK * BAR, countIn: ramped ? 0 : BAR, click: true, keepPhase: true },
    epoch,
  );
  const beat = clock ? (((Math.floor(clock.pos / SLOTS_PER_CLICK) % BAR) + BAR) % BAR) : null;
  return { clock, beat };
}
