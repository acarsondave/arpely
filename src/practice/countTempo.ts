import type { ScaleConfig } from '../drills/scales';
import type { SpiderConfig } from '../drills/spider';
import type { DrillKind, Task } from '../store/model';
import { getPref } from '../store/prefs';
import { startsClicking } from '../store/tempoPrefs';
import { countsByEar } from './Chords';
import { tempoOf } from './coachTempo';
import { COUNT_STEP_MS } from './intro';
import { pickTempo } from './tempo';
import { chordTempo, scaleTempo, timedTempo, type TempoAt } from './tempoKeys';

/** Shorter than this, a beat has no room for its word, so the count takes every other one, as a player would. */
const MIN_STEP_MS = 430;

/** Quizzes: their time runs, but nothing clicks. */
const NO_CLICK: ReadonlySet<DrillKind> = new Set(['circle', 'ear', 'chordtype', 'nextchord', 'finder']);

const stepOf = (bpm: number) => {
  const beat = 60_000 / bpm;
  return beat < MIN_STEP_MS ? beat * 2 : beat;
};

/**
 * How far apart the count's beats are, in ms: the tempo the drill is about to click at, read from where the drill
 * reads it, or COUNT_STEP_MS when it starts with no click.
 */
export async function countStep(task: Task, byEar: boolean, { scales, spider }: { scales: ScaleConfig | null; spider: SpiderConfig | null }): Promise<number> {
  if (NO_CLICK.has(task.drill) || (byEar && task.drill === 'playback')) return COUNT_STEP_MS;
  if (byEar && task.drill === 'spider') return spider?.click ? stepOf(spider.bpm) : COUNT_STEP_MS;
  const [tempo, metronome] = await Promise.all([getPref('tempo'), getPref('metronome')]);
  const at = (t: TempoAt) => stepOf(pickTempo(tempo?.[t.key] ?? [], t.start, Date.now()).bpm);
  if (byEar) {
    if (task.drill === 'scales') return scales?.click ? at(scaleTempo(scales)) : COUNT_STEP_MS;
    const led = await tempoOf(task);
    if (led) return at(led);
  }
  const own = byEar && countsByEar(task) ? chordTempo(task) : timedTempo(task);
  return startsClicking(metronome, own.key) ? at(own) : COUNT_STEP_MS;
}
