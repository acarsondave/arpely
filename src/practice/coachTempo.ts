import { has } from '../audio/coach';
import { patternOf } from '../audio/pattern';
import { savedPatterns } from '../app/strumPatterns';
import type { Run } from '../plan/run';
import type { SessionPlan } from '../plan/session';
import type { Task } from '../store/model';
import { getPref } from '../store/prefs';
import { pickTempo, type TempoPick } from './tempo';
import { patternTempo, timingTempo, type TempoAt } from './tempoKeys';

/*
 * The coach saying a drill's tempo move. Strum timing and patterns pick their tempo only once they mount,
 * after the intro, so at the rest before one the coach reads the same past runs and the intro says the move.
 * Known limit: the read is the drill's, not its outcome. If the next mic gate hands over no mic, or the drill's
 * own read fails and it falls back to its start, it plays a tempo the coach didn't announce.
 */

/** The move read for the task coming next. Kept by task, so a task changed since says nothing. */
let ahead: { task: Task; pick: TempoPick } | null = null;

/** What the coach says about a picked tempo: only a move the rules made, by its value where the voice has it. */
export function tempoLine(pick: TempoPick): string | null {
  if (pick.why !== 'up' && pick.why !== 'down') return null;
  const exact = `tempo_${pick.why}_to-${pick.bpm}`;
  return has(exact) ? exact : `tempo_${pick.why}`;
}

/**
 * The tempo line for `task`'s intro, chosen against the voice speaking it. `take` (the intro itself) uses it
 * up, so a later session can't repeat it.
 */
export function tempoAhead(task: Task, take = false): string[] {
  const line = ahead?.task === task ? tempoLine(ahead.pick) : null;
  if (take) ahead = null;
  return line ? [line] : [];
}

/** Where a task keeps its tempo, if it's a click-led drill; null when it isn't. */
export async function tempoOf(task: Task): Promise<TempoAt | null> {
  if (task.drill === 'timing' || task.drill === 'picking') return timingTempo(task);
  // The same patterns the drill reads, so the same fallback for a name not found among them.
  return task.drill === 'pattern' ? patternTempo(task, patternOf(task, await savedPatterns())) : null;
}

/**
 * At the rest before `run.at`'s task, reads ahead whether its tempo moved, then calls `loadIntro` to load the
 * whole intro with the line in it. Returns the cancel for the rest ending first. A failed read just leaves the move unsaid.
 */
export function readTempoAhead(plan: SessionPlan, run: Run, loadIntro: () => void): () => void {
  ahead = null;
  let live = true;
  const task = plan.tasks[run.at];
  const prev = plan.tasks[run.at - 1];
  (async () => {
    const at = task && (await tempoOf(task));
    // The drill just played files its run as the rest begins: under the same key, this read could beat that write.
    if (!at || (prev && (await tempoOf(prev))?.key === at.key)) return;
    const pick = pickTempo((await getPref('tempo'))?.[at.key] ?? [], at.start, Date.now());
    if (!tempoLine(pick) || !live) return;
    ahead = { task, pick };
    loadIntro();
  })().catch((err: unknown) => console.warn('Coach voice: could not read the next tempo.', err));
  return () => {
    live = false;
  };
}
