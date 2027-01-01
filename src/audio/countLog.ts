/*
 * The wait between two drills in the diagnostics: the rest, what the coach said, what the count waited for and for how
 * long, so a count that comes late can be explained from the file.
 */
import { beginDrill, type DrillLog } from './diagnostics';

let open: DrillLog | null = null;
let watch: ReturnType<typeof setInterval> | undefined;
/** How long the page kept its timers waiting, in all and at worst: a busy device shows here. */
let busy = { all: 0, worst: 0 };

const LOOK_MS = 250;
/** A timer this late is a page held up, not ordinary jitter. */
const LATE_MS = 100;

/** Adds to the wait being recorded. Nothing outside one, so the coach can call it whenever it speaks. */
export const markCount = (kind: string, value?: string | number) => open?.mark(kind, value);

/** The session is now on `stage`, before the drill `next`. The first call opens the record. */
export function countStage(stage: string, next: string) {
  if (!open) {
    open = beginDrill({ kind: 'count-in', targets: [next], pool: [], capo: null, epoch: 0, mic: null, settings: {} });
    busy = { all: 0, worst: 0 };
    let last = performance.now();
    watch = setInterval(() => {
      const late = performance.now() - last - LOOK_MS;
      last += late + LOOK_MS;
      if (late > LATE_MS) busy = { all: busy.all + late, worst: Math.max(busy.worst, late) };
    }, LOOK_MS);
  }
  open.mark(stage);
}

/** The drill has opened (`start`), or the session went elsewhere. */
export function countOver(why: string) {
  if (!open) return;
  clearInterval(watch);
  if (busy.all > 0) open.mark('busy', `${Math.round(busy.all)} ms, ${Math.round(busy.worst)} at once`);
  open.end(why);
  open = null;
}
