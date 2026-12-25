import { useShortcuts } from '../app/shortcuts';
import { railOf, railView, stepAt, type Run } from '../plan/run';
import type { SessionPlan } from '../plan/session';
import { runsOf, type Task } from '../store/model';
import { InfoTip } from '../ui/InfoTip';
import { Microphone, X } from '../ui/icons';
import { useFlatPhone, useSidewaysPhone } from '../ui/orientation';
import { Page, ResultTop } from './frame';

/* What a session puts round its drills: the rail, the Quick tag, the wait for the library. */

/** A step's share of the rail: its whole minutes (4:55 is 5). */
const minutes = (tasks: readonly Task[]) => Math.max(1, Math.round(tasks.reduce((n, t) => n + t.seconds, 0) / 60));

/**
 * Where the session stands: one segment per step, as long as the step; a split task's parts sit closer
 * together inside its segment. Hollow = skipped or not counted. A Quick session draws its whole routine (`railView`).
 */
export function Rail({ plan, run: played, finished = false, live = 0, className = '' }: { plan: Pick<SessionPlan, 'tasks' | 'routine'>; run: Run; finished?: boolean; /** 0-1 of the task in hand. */ live?: number; className?: string }) {
  const { tasks, run, left } = railView(plan, played);
  const segs = railOf(tasks, run, finished, left);
  const steps = runsOf(tasks);
  const at = stepAt(steps, run.at);
  const step = steps[at];
  const part = step && step.tasks.length > 1 ? `, part ${run.at - step.first + 1} of ${step.tasks.length}` : '';
  const label = finished ? 'Session complete' : `Task ${at + 1} of ${steps.length}${part}`;
  return (
    <div className={`flex h-2 gap-1 ${className}`} role="progressbar" aria-label={label} aria-valuenow={finished ? steps.length : at} aria-valuemax={steps.length}>
      {steps.map((s) => (
        <div key={s.tasks[0]?.id} className="flex gap-0.5" style={{ flex: minutes(s.tasks) }}>
          {s.tasks.map((t, k) => {
            const seg = segs[s.first + k];
            return (
              <div key={t.id} className={`relative flex-1 overflow-hidden rounded-full ${seg?.state === 'hollow' ? 'shadow-[inset_0_0_0_1.5px_var(--label3-graphic)]' : 'bg-cell2'}`}>
                {/* No transition: `live` moves once a second with the clock, and the
                    ring beside it steps the same way, so a gliding bar would read as a second clock. */}
                {(seg?.state === 'done' || seg?.state === 'now') && <div className="absolute inset-y-0 left-0 bg-tint" style={{ width: `${seg.state === 'done' ? 100 : live * 100}%` }} />}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export const isQuick = (plan: SessionPlan) => plan.mode === 'quick';

export function QuickTag({ small = false }: { small?: boolean }) {
  return <span className={`inline-flex items-center rounded-full bg-cell2 px-3 font-semibold text-label2 ${small ? 'h-7 text-footnote' : 'h-8 text-subhead'}`}>Quick path</span>;
}

/** A drill waiting on the library: its frame and a still block where the drill will sit, never a blank screen. */
export function DrillLoading({ title, onClose }: { title: string; onClose: () => void }) {
  useShortcuts({ Escape: onClose });
  return (
    <Page>
      <ResultTop title={title} onClose={onClose} />
      <div role="status" aria-busy="true" className="skel mt-6 min-h-0 flex-1 rounded-panel">
        <span className="sr-only">Loading</span>
      </div>
    </Page>
  );
}

/** First drill that needs the mic, mic not yet on: one line, dismissable. */
export function MicTip({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div role="note" className="mx-auto flex w-full max-w-(--tip-w) items-center gap-3 rounded-card bg-cell py-1.5 pr-1.5 pl-4 card-edge">
      <Microphone size={20} weight="fill" className="shrink-0 text-tint" aria-hidden />
      <p className="flex min-w-0 flex-1 items-center text-callout font-semibold">
        Allow the mic
        <span className="ml-1">
          <InfoTip text="Your browser asks next. Pick Always allow so it stops asking every session." />
        </span>
      </p>
      <button type="button" aria-label="Dismiss tip" onClick={onDismiss} className="press grid size-11 shrink-0 place-items-center rounded-full text-label2">
        <X size={18} weight="bold" aria-hidden />
      </button>
    </div>
  );
}

/** Chord width between drills on a sideways phone, where the title, cue and actions share about 200px. */
export function useSidewaysCue() {
  const sideways = useSidewaysPhone(), flat = useFlatPhone();
  return flat ? 68 : sideways ? 84 : undefined;
}
