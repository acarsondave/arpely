import { repSentence, splitReps, unitWord } from '../store/reps';
import { TwoTone } from '../ui/Reps';
import { Check, Flame, Hourglass, MicrophoneSlash, SkipForward, Trophy } from '../ui/icons';
import { useShortcuts } from '../app/shortcuts';
import { useDesktop } from '../ui/media';
import { type RowKind, type Run, rowOf, timeOf } from '../plan/run';
import type { SessionPlan } from '../plan/session';
import type { Task } from '../store/model';
import { Act, CloseButton, counted, mmss, Page, Top } from './frame';
import { isQuick, QuickTag, Rail } from './sessionFrame';

const ROW_SR: Record<RowKind, string> = { done: 'done', timed: 'played, timed', withheld: 'not counted, the mic could not hear', skipped: 'skipped, not counted' };

function RowMark({ kind, small }: { kind: RowKind; small: boolean }) {
  const icon = small ? 15 : 16;
  const look = kind === 'done' ? 'bg-done-wash text-ok' : kind === 'timed' ? 'bg-cell2 text-label2' : 'text-label3-graphic ring-[1.5px] ring-label3-graphic ring-inset';
  return (
    <span role="img" aria-label={ROW_SR[kind]} className={`grid shrink-0 place-items-center rounded-full ${small ? 'size-7' : 'size-8'} ${look}`}>
      {kind === 'done' ? <Check size={icon} weight="bold" /> : kind === 'timed' ? <Hourglass size={icon} weight="bold" /> : kind === 'withheld' ? <MicrophoneSlash size={icon} weight="bold" /> : <SkipForward size={icon - 1} weight="fill" />}
    </span>
  );
}

/**
 * The end of the session. Every step keeps its row; one that produced nothing says so with its mark,
 * and the rail leaves skipped and uncounted steps hollow.
 */
export function Summary({ plan, run, streak, seconds, note, onDone }: { plan: SessionPlan; run: Run; /** Null until the days are read. */ streak: number | null; seconds: number; /** Set when today's record couldn't be saved. */ note: string | null; onDone: () => void }) {
  const desk = useDesktop();
  useShortcuts({ Enter: onDone, Escape: onDone });
  const rows = plan.tasks.map((t: Task) => ({ task: t, result: run.results[t.id] }));
  // Four or five rows stand about as tall as the time card (a save note makes it taller than four), so the two share their edges; other lists keep their own height.
  const level = rows.length === 5 || (rows.length === 4 && !note) ? '' : 'max-h-full self-center';
  const bests = rows.filter((r) => r.result?.score?.best).length;
  const list = (
    <ol aria-label="What this session did" className={`thin-scroll min-h-0 overflow-y-auto rounded-${desk ? 'panel' : 'card'} bg-cell card-edge ${desk ? level : 'mt-4'}`}>
      {rows.map(({ task, result }, i) => {
        const kind = rowOf(result);
        const open = kind === 'withheld' || kind === 'skipped';
        // A scored run shows its number; one on the clock alone shows the time played, every take that counted. A skip shows nothing.
        const value = kind === 'skipped' || !result ? null : (result.score?.value ?? mmss(timeOf(result)));
        const reps = kind === 'done' ? splitReps(result?.score?.reps) : undefined;
        const trophy = (show: string) => result?.score?.best && <Trophy size={desk ? 22 : 18} weight="fill" role="img" aria-label="New best" className={`fx-pop shrink-0 text-tint ${show}`} />;
        return (
          <li key={task.id} className={`flex items-center gap-${desk ? 4 : 3} ${desk ? 'min-h-15 px-5' : 'min-h-12 px-4'} ${i ? 'shadow-[inset_0_0.5px_0_var(--sep)]' : ''}`}>
            <RowMark kind={kind} small={!desk} />
            <span className={`min-w-0 flex-1 ${reps ? 'max-narrow:flex max-narrow:flex-col max-narrow:gap-1.5 max-narrow:py-3' : ''}`}>
              <span className="flex items-center gap-2">
                <span className={`my-2 line-clamp-2 min-w-0 flex-1 leading-tight break-words ${reps ? 'max-narrow:my-0' : ''} ${desk ? 'text-title3' : 'text-body'} ${open ? 'text-label2' : desk ? 'font-semibold' : 'font-medium'}`}>{task.title}</span>
                {reps && trophy('narrow:hidden')}
              </span>
              {/* Too narrow for the bar beside the name: it goes under it. */}
              {reps && !desk && <TwoTone {...reps} className="h-1.5 w-full narrow:hidden" />}
            </span>
            {trophy(reps ? 'max-narrow:hidden' : '')}
            {reps && <TwoTone {...reps} className={`h-1.5 shrink-0 ${desk ? 'w-20' : 'w-10 max-narrow:hidden'}`} />}
            {value && (
              <span className={`num shrink-0 ${reps ? (desk ? 'min-w-24 text-right' : 'min-w-14 text-right') : ''} ${desk ? 'text-title3 font-bold' : 'text-body font-semibold'} ${open ? 'text-label3' : ''}`}>
                {value}
                {result?.score?.unit && <span className={`font-normal text-label2 ${desk ? 'ml-1.5 text-body' : 'ml-1 text-subhead'}`}>{unitWord(result.score.unit, result.score.reps)}</span>}
                {reps && <span className="sr-only">, {repSentence(reps)}</span>}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
  const streakChip = streak !== null && (
    <span className={`flex items-center font-bold text-tint-text ${desk ? 'gap-1.5 pb-1 text-title2' : 'gap-1 text-title3'}`} role="img" aria-label={`${streak} day streak`}>
      <Flame size={desk ? 28 : 22} weight="fill" className="text-tint" aria-hidden />
      <span className="num">{streak}</span>
    </span>
  );
  const sr = `Session complete. ${counted(Math.floor(seconds / 60), 'minute')} ${counted(seconds % 60, 'second')}.${bests ? ` ${bests === 1 ? 'One new best' : `${bests} new bests`}.` : ''}`;
  if (desk) {
    return (
      <Page sr={sr}>
        <Top title={plan.routineName} extra={<div className="flex items-center gap-4">{isQuick(plan) && <QuickTag />}<CloseButton label="Done" onClick={onDone} /></div>} />
        <div className="mx-auto grid min-h-0 w-full max-w-(--summary-w) flex-1 content-center gap-5 pt-4" style={{ gridTemplateColumns: 'minmax(0, 1fr) var(--desk-summary)', gridTemplateRows: 'fit-content(100%)' }}>
          {list}
          <section aria-label="Session" className={`flex min-h-0 flex-col justify-center gap-6 rounded-panel bg-cell card-edge p-7 ${level}`}>
            <div className="flex items-end justify-between gap-4">
              <span className="num text-display-m leading-none font-bold tracking-tight">{mmss(seconds)}</span>
              {streakChip}
            </div>
            <Rail plan={plan} run={run} finished />
            {note && <p role="alert" className="text-footnote text-bad">{note}</p>}
            <div className="flex">
              <Act kind="primary" icon={<Check size={22} weight="bold" aria-hidden />} label="Done" keys="Enter" onClick={onDone} />
            </div>
          </section>
        </div>
      </Page>
    );
  }
  return (
    <Page sr={sr}>
      <Rail plan={plan} run={run} finished />
      <div className="flex min-h-0 flex-1 flex-col pt-5">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-title1 font-bold">{plan.routineName}</h1>
            {isQuick(plan) && <span className="mt-1 inline-flex h-7 items-center rounded-full bg-cell2 px-3 text-footnote font-semibold text-label2">Quick path</span>}
          </div>
          <div className="flex shrink-0 items-center gap-3 pb-1 text-title3 font-bold">
            <span className="num">{mmss(seconds)}</span>
            {streakChip}
          </div>
        </div>
        {list}
        {note && <p role="alert" className="mt-3 text-footnote text-bad">{note}</p>}
      </div>
      <div className="mt-4 flex w-full shrink-0">
        <Act kind="primary" icon={<Check size={22} weight="bold" aria-hidden />} label="Done" keys="Enter" onClick={onDone} />
      </div>
    </Page>
  );
}
