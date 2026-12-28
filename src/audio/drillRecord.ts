import { useEffect, useRef, useState } from 'react';
import { audioInput } from './browser';
import { beginDrill, type DrillLog, type DrillSpec } from './diagnostics';
import type { MicInfo } from './micInfo';

type Take = { key: string; epoch: number };

/**
 * One take's diagnostics record across its pauses. `start` begins it on the take's first run; a later run of
 * the same take is a resume and re-reads the mic. `close` ends it: finish when the result screen comes up (so
 * time spent reading results isn't drill time), again for a higher epoch, new for another take, leave (null).
 */
export function takeRecorder(micInfo: () => MicInfo | null) {
  let open: { log: DrillLog; take: Take } | null = null;
  return {
    get log(): DrillLog | null {
      return open?.log ?? null;
    },
    start(spec: () => Omit<DrillSpec, 'mic' | 'epoch'>, take: Take): DrillLog {
      if (open?.take.key === take.key) {
        open.log.mark('resume');
        open.log.mic(micInfo());
        return open.log;
      }
      open?.log.end('new');
      open = { log: beginDrill({ ...spec(), epoch: take.epoch, mic: micInfo() }), take };
      return open.log;
    },
    close(now: (Take & { over: boolean }) | null) {
      if (!open || (now && !now.over && now.key === open.take.key)) return;
      open.log.end(!now ? 'leave' : now.key === open.take.key ? 'finish' : now.epoch > open.take.epoch ? 'again' : 'new');
      open = null;
    },
  };
}

/**
 * A take's recorder for a drill hook. Call it before the effect that runs the take.
 *
 * Leaving ends the take a microtask after unmount, so the run effect's cleanup (declared later, so run
 * later) still records its stop and unsettled strums first. A remount in the same commit (StrictMode's
 * double run) cancels it: nothing left. In dev that double run still opens each take with a stop/resume
 * pair and a repeated step mark; production builds have neither.
 */
export function useDrillRecord(key: string, epoch: number, over: boolean) {
  const [rec] = useState(() => takeRecorder(() => audioInput.micInfo()));
  const mounted = useRef(false);
  useEffect(() => rec.close({ key, epoch, over }), [rec, key, epoch, over]);
  useEffect(() => {
    mounted.current = true;
    // A mic switched mid-take with no pause: marked when the new one goes live (mic() skips an unchanged one).
    const unsubscribe = audioInput.subscribe(() => {
      const info = audioInput.micInfo();
      if (info) rec.log?.mic(info);
    });
    return () => {
      mounted.current = false;
      unsubscribe();
      queueMicrotask(() => {
        if (!mounted.current) rec.close(null);
      });
    };
  }, [rec]);
  return rec;
}
