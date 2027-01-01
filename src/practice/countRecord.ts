import { useEffect } from 'react';
import { countOver, countStage, markCount } from '../audio/countLog';
import type { Task } from '../store/model';

const WAITING = new Set(['rest', 'intro', 'gate', 'tune', 'headphones']);

/** Keeps the wait before each drill in the diagnostics, from the rest or the intro until the drill opens. */
export function useCountRecord(stage: string, task: Task | undefined, rest: number) {
  const next = task ? [task.drill, ...(task.chords ?? [])].join(' ') : '';
  useEffect(() => {
    if (!WAITING.has(stage)) return countOver(stage === 'task' ? 'start' : 'leave');
    countStage(stage, next);
    if (stage === 'rest') markCount('seconds', rest);
  }, [stage, next, rest]);
  useEffect(() => () => countOver('leave'), []);
}
