import type { ReactNode } from 'react';
import { ArrowCounterClockwise, Check, PencilSimple, Play, SkipForward } from '../ui/icons';
import { useShortcuts } from '../app/shortcuts';
import { Plaque } from '../ui/Plaque';
import { useDeskStep, useDesktop, useShortPhone } from '../ui/media';
import { Ring } from '../ui/Ring';
import { isSpiderWalk } from '../ui/SpiderCue';
import { type Run, placeIn, railView, stepAt } from '../plan/run';
import type { SessionPlan } from '../plan/session';
import { runsOf } from '../store/model';
import { Act, Actions, CloseButton, Page, NoteTip, ResultTop, TaskCue } from './frame';
import { CoachBar, type Voice } from './coachBar';
import { isQuick, MicTip, QuickTag, Rail, useSidewaysCue } from './sessionFrame';

export { Summary } from './CoachSummary';

/**
 * The routine as a list on desktop: what's done, where you are, what's left. Same marks as the summary.
 * A split task is one row; its parts show as pips under the row in hand.
 */
function RoutineList({ plan, run: played }: { plan: SessionPlan; run: Run }) {
  // The whole routine on a Quick session too, as the rail: steps it left out read as passed.
  const { tasks, run, left } = railView(plan, played);
  const steps = runsOf(tasks);
  const at = stepAt(steps, run.at);
  return (
    <aside aria-label="Routine" className="flex min-h-0 flex-col overflow-hidden rounded-panel bg-cell card-edge p-2">
      <ol className="thin-scroll flex min-h-0 flex-col overflow-y-auto">
        {steps.map((s, i) => {
          const past = i < at;
          const now = i === at;
          // Done only when every part counted, as the rail, which draws a skipped part hollow.
          const filled = s.tasks.every((t) => left.has(t.id) || ['done', 'counted'].includes(run.results[t.id]?.outcome ?? ''));
          // A step a Quick session left out keeps the fill, but is not said to be done.
          const out = s.tasks.every((t) => left.has(t.id));
          const part = run.at - s.first;
          return (
            <li key={s.tasks[0]?.id} aria-current={now ? 'step' : undefined} className={`flex min-h-14 items-center gap-3 rounded-xl px-3 py-2 ${now ? 'bg-tint/12' : ''}`}>
              <span
                role="img"
                aria-label={past ? (out ? 'not in this session' : filled ? 'done' : 'not counted') : now ? 'now' : 'to come'}
                className={`grid size-7 shrink-0 place-items-center rounded-full ${past && filled ? 'bg-done-wash text-ok' : now ? 'bg-tint text-on-tint' : 'shadow-[inset_0_0_0_1.5px_var(--label3-graphic)]'}`}
              >
                {past && filled ? <Check size={15} weight="bold" /> : now ? <Play size={13} weight="fill" /> : null}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className={`min-w-0 truncate text-body ${now ? 'font-bold' : past ? 'text-label2' : 'font-medium'}`}>{s.title}</span>
                {now && s.tasks.length > 1 && (
                  <span role="img" aria-label={`part ${part + 1} of ${s.tasks.length}`} className="flex gap-1">
                    {s.tasks.map((t, k) => (
                      <span key={t.id} className={`h-1.5 w-6 rounded-full ${k < part ? 'bg-tint' : k === part ? 'bg-tint/50' : 'bg-cell2'}`} />
                    ))}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

/** The coached stage: the routine list left and the work right on desktop; the work alone on a phone. */
function CoachStage({ plan, run, label, children }: { plan: SessionPlan; run: Run; label: string; children: ReactNode }) {
  const desk = useDesktop();
  if (!desk) return <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-8 sideways:gap-4">{children}</div>;
  return (
    <div className="grid min-h-0 flex-1 gap-5 pt-4" style={{ gridTemplateColumns: 'var(--desk-routine) minmax(0, 1fr)' }}>
      <RoutineList plan={plan} run={run} />
      <section aria-label={label} className="flex min-h-0 flex-col items-center justify-center gap-(--gap-coach) overflow-hidden rounded-panel bg-cell card-edge px-8 py-6">
        {children}
      </section>
    </div>
  );
}

/**
 * Three beats. While the coach talks a light travels across them (no length claimed); then they fill
 * 3·2·1. `lit` is how many are filled, 0 while the coach talks.
 */
function CountIn({ lit }: { lit: number }) {
  return (
    <div className="flex items-center justify-center gap-4" role="status" aria-label={lit > 0 ? `Starting in ${4 - lit}` : 'Starting soon'}>
      {[0, 1, 2].map((i) => (
        <span key={i} style={{ ['--i' as string]: i }} className={`beat size-5 rounded-full ${lit > 0 ? (i < lit ? 'is-lit bg-tint' : 'bg-cell2') : 'is-travel bg-cell2'}`} />
      ))}
    </div>
  );
}

/** Before each drill: what's next, shown, then three beats. */
export function Intro({ plan, run, count, hint, voice, onDismissHint, onExit }: { plan: SessionPlan; run: Run; count: number; hint: boolean; voice: Voice; onDismissHint: () => void; onExit: () => void }) {
  const desk = useDesktop();
  const step = useDeskStep();
  const cue = useSidewaysCue();
  // Every key a hint on these screens names is bound here.
  useShortcuts({ Escape: onExit });
  const task = plan.tasks[run.at];
  if (!task) return null;
  // Named on the rail's tasks: a Quick session keeps a split step's name with one pair ticked.
  const { step: title, pair } = placeIn(plan, run).name;
  const sr = count > 0 ? `Starting in ${4 - count}` : `Up next: ${title}${pair ? `, ${pair}` : ''}.`;
  const Heading = desk ? 'h2' : 'h1';
  const body = (
    <>
      {/* The phone screen's heading; on desktop it heads the stage beside the routine list. */}
      <div className="flex max-w-full items-center gap-2">
        <Heading className="min-w-0 text-center text-title1 font-bold md:text-large">{title}</Heading>
        <NoteTip task={task} />
      </div>
      <TaskCue task={task} big={desk} width={desk ? INTRO_CHORD[step] : cue} />
      <CountIn lit={count} />
    </>
  );
  // Desktop keeps the tip in the stage; a phone parks it under the centred group so the group doesn't shift.
  return (
    <Page sr={sr}>
      <CoachBar plan={plan} run={run} voice={voice} onExit={onExit} />
      {desk ? (
        <CoachStage plan={plan} run={run} label="Up next">
          {body}
          {hint && <MicTip onDismiss={onDismissHint} />}
        </CoachStage>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-8 sideways:gap-4 flat-phone:gap-2">{body}</div>
          {hint && <MicTip onDismiss={onDismissHint} />}
        </>
      )}
    </Page>
  );
}

/** Desktop rest ring and chord sizes by window step (icon rail, full nav, wide, extra wide). */
/** Up-next chord widths by desktop step: the cue is the screen's subject, so it scales with the window. */
const INTRO_CHORD = [170, 170, 210, 270] as const;
/** Resume's chord cue by desktop step: a little smaller than the intro's. */
const RESUME_CHORD = [150, 150, 190, 250] as const;
const REST_RING = [220, 280, 340, 420] as const;
const REST_CHORD = [112, 140, 170, 220] as const;

/** Rest between drills. The ring's size is the rest's length; its arc is what's left. */
export function Rest({ plan, run, left, total, voice, onSkip, onExit }: { plan: SessionPlan; run: Run; left: number; total: number; voice: Voice; onSkip: () => void; onExit: () => void }) {
  const desk = useDesktop();
  useShortcuts({ s: onSkip, Escape: onExit });
  const step = useDeskStep();
  const shortPhone = useShortPhone();
  const cue = useSidewaysCue();
  const next = plan.tasks[run.at];
  const upNext = placeIn(plan, run).name;
  const short = total <= 10;
  const size = (desk ? REST_RING[step] : cue ? 152 : shortPhone ? (next && (next.chords?.length || isSpiderWalk(next)) ? 144 : 200) : 220) * (short ? 0.62 : 1);
  const chordW = desk ? REST_CHORD[step] : (cue ?? 96);
  return (
    <Page sr={`Rest, ${left} seconds.${next ? ` Next: ${upNext.pair ?? upNext.step}.` : ''}`}>
      <CoachBar plan={plan} run={run} voice={voice} onExit={onExit} />
      <CoachStage plan={plan} run={run} label="Rest">
        <div className={`flex max-w-full items-center justify-center ${desk ? 'gap-(--gap-rest)' : 'flex-col gap-6 sideways:flex-row sideways:gap-12 flat-phone:pb-3'}`}>
          <Ring size={size} stroke={desk ? 10 : 8} value={1 - left / total} color="var(--label3-graphic)">
            <span className={`num font-bold ${short ? 'text-display-s' : desk ? 'text-display-m' : 'text-display-s'}`}>{left}</span>
          </Ring>
          {next && (
            <div className="flex max-w-full min-w-0 flex-col items-center gap-4 sideways:gap-2 flat-phone:gap-1">
              <span className="text-callout font-semibold text-label2">Next</span>
              <span className="text-center text-title2 font-bold flat-phone:line-clamp-1">{upNext.pair ?? upNext.step}</span>
              <TaskCue task={next} big={desk} width={chordW} />
            </div>
          )}
        </div>
      </CoachStage>
      <Actions bounded={!desk}>
        <div className={`flex ${desk ? 'ml-auto w-(--act-rest-w)' : 'w-full'}`}>
          <Act icon={<SkipForward size={22} weight="fill" aria-hidden />} label="Skip rest" keys="S" onClick={onSkip} />
        </div>
      </Actions>
    </Page>
  );
}

/** Coming back to a session left part-way. */
export function Resume({ plan, run, onResume, onRestart, onExit }: { plan: SessionPlan; run: Run; onResume: () => void; onRestart: () => void; onExit: () => void }) {
  const desk = useDesktop();
  useShortcuts({ Enter: onResume, Escape: onExit });
  const deskStep = useDeskStep();
  const cue = useSidewaysCue();
  const task = plan.tasks[run.at];
  if (!task) return null;
  // Counted on the rail's steps, so a Quick session says where it stands in the routine the bar draws.
  const place = placeIn(plan, run);
  const parts = place.parts > 1 ? `, pair ${place.part + 1} of ${place.parts}` : '';
  const sr = `Stopped at task ${place.step + 1} of ${place.steps}${parts}.`;
  const actions = (
    <div className={`flex w-full ${desk ? 'max-w-(--resume-actions-w) gap-3' : 'gap-2.5'}`}>
      <Act icon={<ArrowCounterClockwise size={22} weight="bold" aria-hidden />} label="Start over" onClick={onRestart} />
      <Act kind="primary" icon={<Play size={22} weight="fill" aria-hidden />} label="Resume" keys="Enter" onClick={onResume} />
    </div>
  );
  if (desk) {
    return (
      <Page sr={sr}>
        <ResultTop title={plan.routineName} actions={isQuick(plan) ? <QuickTag /> : undefined} onClose={onExit} />
        <CoachStage plan={plan} run={run} label="Where you stopped">
          <div className="flex max-w-full items-center gap-2">
            <h2 className="min-w-0 text-center text-large font-bold">{place.name.step}</h2>
            <NoteTip task={task} />
          </div>
          <TaskCue task={task} big width={RESUME_CHORD[deskStep]} />
          {actions}
        </CoachStage>
      </Page>
    );
  }
  return (
    <Page sr={sr}>
      <div className="flex items-center gap-3">
        <CloseButton onClick={onExit} />
        {cue && <h1 className="min-w-0 truncate text-title2 font-bold">{plan.routineName}</h1>}
        {cue && isQuick(plan) && <QuickTag small />}
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-7 sideways:gap-4">
        {!cue && (
          <div className="flex flex-col items-center gap-2">
            <h1 className="text-center text-title1 font-bold">{plan.routineName}</h1>
            {isQuick(plan) && <QuickTag small />}
          </div>
        )}
        <Rail plan={plan} run={run} className="shrink-0" />
        <div className="flex flex-col items-center gap-4 sideways:gap-2 flat-phone:gap-1">
          <div className="flex max-w-full items-center gap-2">
            <h2 className="min-w-0 text-center text-title2 font-bold flat-phone:line-clamp-1">{place.name.pair ?? place.name.step}</h2>
            <NoteTip task={task} />
          </div>
          <TaskCue task={task} big={false} width={cue} />
        </div>
      </div>
      {actions}
    </Page>
  );
}

/**
 * A routine with nothing to practise in it, reached by opening Practice with no session (a direct visit,
 * a reload) on a routine that has no tasks. One line and the fix.
 */
export function Empty({ routine, onDone, onEdit }: { routine: string; onDone: () => void; onEdit: () => void }) {
  const desk = useDesktop();
  useShortcuts({ Escape: onDone });
  const line = <p className={`text-center font-semibold ${desk ? 'text-title2' : 'text-title3'}`}>No drills in this routine yet</p>;
  const actions = (
    <>
      <Act label="Done" onClick={onDone} />
      <Act kind="primary" icon={<PencilSimple size={22} weight="bold" aria-hidden />} label="Edit routine" onClick={onEdit} />
    </>
  );
  if (desk) {
    return (
      <Page>
        <ResultTop title={`${routine} routine`} onClose={onDone} />
        <section aria-label="Routine" className="mt-4 flex min-h-0 flex-1 flex-col items-center justify-center gap-8 overflow-hidden rounded-panel bg-cell card-edge px-8">
          <div className="flex flex-col items-center gap-5">
            <Plaque art="empty" size={88} />
            {line}
          </div>
          <div className="flex w-full max-w-(--tip-w) gap-3">{actions}</div>
        </section>
      </Page>
    );
  }
  return (
    <Page>
      <ResultTop title="" onClose={onDone} />
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5">
        <Plaque art="empty" size={72} />
        {line}
      </div>
      <div className="flex w-full gap-2.5">{actions}</div>
    </Page>
  );
}
