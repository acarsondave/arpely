/* Leaving a practice session safely: one close at a time, and a filmed take kept before the page goes. */

/**
 * Closing a single task: Done writes today's mark first and stays put to say a failed write; the next
 * Done, or close or Esc at any time, leaves whatever the write did. One close at a time, so a double
 * Enter neither writes nor leaves twice.
 */
export function singleClose(save: (id: string) => Promise<unknown>, leave: () => void, note: (err: unknown) => void) {
  let state: 'idle' | 'busy' | 'failed' = 'idle';
  return async (mark: string | null, always = false) => {
    if (state === 'busy') return;
    if (mark && state === 'idle') {
      state = 'busy';
      try {
        await save(mark);
      } catch (err) {
        state = 'failed';
        if (!always) {
          note(err);
          return;
        }
        // Leaving regardless lands on Today, which can't show it, so the console is the only place left to say so.
        console.error('Today’s practice couldn’t be saved.', err);
      }
    }
    leave();
  };
}

/**
 * Leaving while filming waits for the take. Every Close pressed during the save waits on that one save, so
 * only the first leaves once it's kept: without a mark to hold a second `close`, each would navigate. A take
 * that can't be kept (`lost`) frees the next Close, unless the session is already `gone`: no Close can follow, so it leaves.
 */
export function leaveAfterTake() {
  let waiting = false;
  return (stop: () => Promise<boolean>, go: () => void, gone: () => boolean = () => false, lost = () => {}) => {
    if (waiting) return;
    waiting = true;
    // A stop that throws counts as not kept: Close stays usable instead of going dead.
    void stop()
      .catch((e: unknown) => {
        console.error('Clip not kept', e);
        return false;
      })
      .then((kept) => {
        waiting = false;
        (kept || gone() ? go : lost)();
      });
  };
}
