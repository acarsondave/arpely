import { useState } from 'react';
import { advance, saveRun, type Run } from '../plan/run';

type Exit = {
  run: Run;
  /** No task follows, so there is no place to keep: Exit ends the session on its summary. */
  last: boolean;
  /** The finished task's id when it counts for today. */
  mark: string | null;
  save: (id: string) => Promise<unknown>;
  note: (err: unknown) => void;
  /** Runs `go` once any take is kept, or `lost` when it can't be. */
  leave: (go: () => void, lost: () => void) => void;
  mounted: () => boolean;
  exit: () => void;
  finish: () => void;
};

/**
 * Exit on a coached result: the task counts as Next would count it, and the session reopens on the one after.
 * A tick that can't be written holds the result to say so; the next Exit tries once more and leaves regardless.
 */
export function useExitResult({ run, last, mark, save, note, leave, mounted, exit, finish }: Exit) {
  const [waiting, setWaiting] = useState(false);
  // The run it failed on, so another go at the drill (a new run) starts clean.
  const [failedOn, setFailedOn] = useState<Run | null>(null);
  const failed = failedOn === run;
  const go = async () => {
    try {
      if (mark) await save(mark);
    } catch (err) {
      note(err);
      if (!failed && mounted()) {
        setFailedOn(run);
        setWaiting(false);
        return;
      }
    }
    // Gone already (Back while a take saved): a newer session may own the saved place by now.
    if (mounted()) saveRun(advance(run));
    exit();
  };
  const press = () => {
    if (waiting) return;
    if (last) {
      finish();
      return;
    }
    setWaiting(true);
    leave(() => void go(), () => setWaiting(false));
  };
  // `waiting` lasts until the page leaves, or until the take or the tick fails.
  return { press, waiting, failed };
}
