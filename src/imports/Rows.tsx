import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, navigate } from '../app/router';
import { editPath, newSongPath } from '../songs/search';
import { stopsOf } from '../songs/check/stops';
import { fmt } from '../songs/timeline';
import { Button, buttonClass } from '../ui/Button';
import { ArrowCounterClockwise, ArrowDown, ArrowUp, Check, CircleNotch, Copy, DotsThree, Pause, Play, WarningCircle, X, YoutubeLogo } from '../ui/icons';
import { MenuList, Popover } from '../ui/Popover';
import { answerYes, retry } from './actions';
import type { Job, StepId } from './helperTypes';
import { secondsOf, titleOf, videoOf, type Row } from './rows';
import { FAILED_TWICE, failureOf, questionOf, refusalOf, stepHeld, stepName, type Held } from './words';

/* One lesson in the imports list, for each place it can be in. */

export type Acts = {
  /** Tells the helper something, and says so on the page when it couldn't be told. */
  tell: (run: () => Promise<unknown>, row?: Row) => void;
  drop: (row: Row) => void;
  addAnother: () => void;
};

function Thumb({ video }: { video: string | null }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="grid h-12 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-cell2 text-label2 @max-[14rem]:hidden" aria-hidden>
      {video && !broken ? <img src={`https://i.ytimg.com/vi/${video}/mqdefault.jpg`} alt="" className="size-full object-cover" onError={() => setBroken(true)} /> : <YoutubeLogo size={22} />}
    </span>
  );
}

const rowId = (id: string) => `import-${id}`;
export const focusRow = (id: string) => document.getElementById(rowId(id))?.focus();
/** Keeps the keyboard's place on a row that goes to another group, maybe more than once, or that is about to come back. */
export function followRow(id: string): 'on it' | 'missing' | 'left' {
  const row = document.getElementById(rowId(id));
  if (document.activeElement === document.body) row?.focus();
  if (row?.contains(document.activeElement)) return 'on it';
  return row || document.activeElement !== document.body ? 'left' : 'missing';
}

function Card({ row, note, children, below }: { row: Row; note: ReactNode; children?: ReactNode; below?: ReactNode }) {
  return (
    <li id={rowId(row.id)} tabIndex={-1} className="@container min-w-0 rounded-panel bg-cell p-3 card-edge">
      {/* With large text on a small phone there is no room beside the name, so its buttons go under it. */}
      <div className="flex min-h-12 items-center gap-3 @max-[14rem]:flex-wrap @max-[14rem]:justify-end">
        <Thumb key={videoOf(row)} video={videoOf(row)} />
        <div className="min-w-0 flex-1 leading-tight @max-[14rem]:basis-full">
          <p className="line-clamp-2 text-body font-semibold break-words">{titleOf(row)}</p>
          <p className="mt-0.5 text-footnote text-label2">{note}</p>
        </div>
        {children}
      </div>
      {below}
    </li>
  );
}

const Cancel = ({ row, acts }: { row: Row; acts: Acts }) => (
  <button type="button" aria-label={`Remove ${titleOf(row)}`} onClick={() => acts.drop(row)} className="press -mr-1 grid size-11 shrink-0 place-items-center rounded-full text-label2">
    <X size={18} weight="bold" aria-hidden />
  </button>
);

/** A lesson with nothing to do but wait, or be taken off the list. */
export const Plain = ({ row, note, acts }: { row: Row; note: string; acts: Acts }) => (
  <Card row={row} note={note}>
    <Cancel row={row} acts={acts} />
  </Card>
);

/** What can be done to a row, behind one button. */
function Options({ row, groups }: { row: Row; groups: Parameters<typeof MenuList>[0]['groups'] }) {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const label = `Options for ${titleOf(row)}`;
  return (
    <>
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={!!menu} onClick={(e) => setMenu(menu ? null : e.currentTarget)} className="press -mr-1 grid size-11 shrink-0 place-items-center rounded-full text-label2">
        <DotsThree size={22} weight="bold" aria-hidden />
      </button>
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)} label={label} role="menu" align="end" width={220}>
          <MenuList onClose={() => setMenu(null)} groups={groups} />
        </Popover>
      )}
    </>
  );
}
const dropItem = (row: Row, acts: Acts) => ({ label: 'Remove', icon: <X size={18} aria-hidden />, run: () => acts.drop(row), danger: true });

/** `move`: to the front of the line, or one place up or down it. */
export function Queued({ row, place, end, behind, move, acts }: { row: Row; place: number; end: boolean; /** Someone else's lesson is running here. */ behind: boolean; move: (to: 'first' | -1 | 1) => void; acts: Acts }) {
  const seconds = secondsOf(row);
  const begun = row.job?.steps.some((s) => s.state === 'done');
  // One place up from second is the front.
  const second = place === 1;
  const up = [
    { label: 'Do this next', icon: <Play size={18} aria-hidden />, run: () => move('first') },
    ...(second ? [] : [{ label: 'Move up', icon: <ArrowUp size={18} aria-hidden />, run: () => move(-1) }]),
  ];
  const down = [{ label: 'Move down', icon: <ArrowDown size={18} aria-hidden />, run: () => move(1) }];
  return (
    <Card row={row} note={<span className="num">{behind ? 'Waiting for another lesson on this computer' : [seconds && fmt(seconds), begun && 'picks up where it stopped'].filter(Boolean).join(' · ') || 'In line'}</span>}>
      <Options row={row} groups={[[...(place === 0 ? [] : up), ...(end ? [] : down)], [dropItem(row, acts)]]} />
    </Card>
  );
}

export function ToCheck({ row, acts }: { row: Row; acts: Acts }) {
  const { chart } = row;
  if (!chart) return null;
  const left = stopsOf(chart).length;
  const note = [chart.artist, left === 0 ? 'nothing to check' : `${left} ${left === 1 ? 'thing' : 'things'} to check`].filter(Boolean).join(' · ');
  return (
    <Card row={row} note={note}>
      <Link to={editPath(row.id)} aria-label={`Check ${titleOf(row)}`} className={`${buttonClass('tonal', false, 'desk')} shrink-0`}>
        {/* Counted from the first answer on. Its date says less: a chart that was removed and put back has one too. */}
        {chart.asked ? 'Continue' : 'Check'}
      </Link>
      <Options row={row} groups={[[dropItem(row, acts)]]} />
    </Card>
  );
}

const MARK: Record<Job['steps'][number]['state'], ReactNode> = {
  done: <Check size={16} weight="bold" className="text-ok" aria-label="Done" />,
  now: <CircleNotch size={16} weight="bold" className="animate-spin text-tint motion-reduce:animate-none" aria-label="Under way" />,
  next: <span className="size-1.5 rounded-full bg-label3-graphic" role="img" aria-label="Not started" />,
  failed: <WarningCircle size={16} weight="fill" className="text-bad" aria-label="Stopped" />,
};

const HEARING: Record<string, string> = { beat: 'Finding the beat', chords: 'Hearing the chords', strum: 'Hearing the strum' };
/** How far a step is, in what the helper counted. Nothing here is an estimate. */
const farOf = ({ done = 0, of, part }: Job['steps'][number]) => (part && HEARING[part]) ?? (of ? `${Math.min(100, Math.floor((done / of) * 100))}%` : null);

const Steps = ({ job, held }: { job: Job; held: Held }) => (
  <ol className="mt-3 grid gap-1 border-t border-sep/60 pt-3">
    {job.steps.map((s) => {
      const stopped = s.state === 'now' && stepHeld(held, s.id);
      const far = s.state === 'now' && !stopped ? farOf(s) : null;
      return (
        <li key={s.id} className="flex min-h-7 items-center gap-2.5 text-subhead">
          <span className="grid size-5 shrink-0 place-items-center">{stopped ? <Pause size={14} weight="fill" className="text-label2" aria-label="On hold" /> : MARK[s.state]}</span>
          <span className={s.state === 'next' ? 'text-label2' : 'text-label'}>{stepName(s.id)}</span>
          {far && <span className="num ml-auto text-footnote text-label2">{far}</span>}
        </li>
      );
    })}
  </ol>
);

/** The lesson being worked on: what is happening, what it has found, and how long the last one took on this computer. */
export function Running({ row, last, held, acts }: { row: Row; last: { minutes: number } | null; held: Held; acts: Acts }) {
  const { job } = row;
  if (!job) return null;
  const minutes = Math.floor(job.workedSeconds / 60);
  const found = [...(job.found.chords ?? []), ...(job.found.capo ? [`Capo ${job.found.capo}`] : [])];
  const took = last && Math.max(1, Math.round(last.minutes));
  return (
    <Card
      row={row}
      note={<span className="num">{held === 'all' ? 'On hold' : minutes < 1 ? 'Just started' : `${minutes} min so far`}{took && ` · the last import took ${took} min`}</span>}
      below={
        <>
          <Steps job={job} held={held} />
          {found.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-sep/60 pt-3">
              <span className="mr-1 text-footnote text-label2">Found so far</span>
              {found.map((f) => (
                <span key={f} className="fx-pop num rounded-full bg-cell2 px-2.5 py-1 text-footnote font-semibold">{f}</span>
              ))}
            </div>
          )}
        </>
      }
    >
      <Cancel row={row} acts={acts} />
    </Card>
  );
}

function CopyDetails({ row, step }: { row: Row; step: StepId | null }) {
  const [said, setSaid] = useState('Copy details');
  const copy = () => navigator.clipboard.writeText(`${row.record.link} stopped at: ${stepName(step)}`).then(() => setSaid('Copied'), () => setSaid('Copying was not allowed'));
  return <Button size="desk" kind="line" onClick={() => void copy()}><Copy size={16} aria-hidden /><span role="status">{said}</span></Button>;
}

/** Said in words: 90:00 in a sentence reads like a time of day. */
const sayLength = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : [`${Math.floor(minutes / 60)} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');
};

/** A lesson that can't go on alone: what happened, then the way forward first and the way out second. */
export function NeedsYou({ row, acts }: { row: Row; acts: Acts }) {
  const { id, job, damaged } = row;
  const act = (label: string, run: () => void, kind: 'tonal' | 'line' = 'line') => <Button size="desk" kind={kind} onClick={run}>{label}</Button>;
  const drop = (label = 'Remove') => act(label, () => acts.drop(row));
  const say = (title: string, note: string, buttons: ReactNode) => (
    <Card
      row={row}
      note={<span className="font-medium text-label">{title}</span>}
      below={
        <>
          <p className="mt-2.5 text-subhead leading-snug text-label2">{note}</p>
          <div className="mt-3 flex flex-wrap gap-2">{buttons}</div>
        </>
      }
    />
  );
  if (damaged) return say('This one got stuck between the helper and Arpely', 'Your other lessons go on. Reloading Arpely tries it once more.', <>{act('Reload', () => location.reload(), 'tonal')}{drop()}</>);
  if (!job) return null;
  const { refusal, question, failed } = job;
  if (job.state === 'refused') {
    const r = refusalOf(refusal);
    return say(r.title, r.note, <>{r.again && act('Try again', () => acts.tell(() => retry(id), row), 'tonal')}{drop()}</>);
  }
  if (job.state === 'ask') {
    const q = questionOf(question);
    if (!question || !q) return say('The helper has a question about this one', 'It is new to this version of Arpely. Reload Arpely to read it.', <>{act('Reload', () => location.reload(), 'tonal')}{drop()}</>);
    const seconds = secondsOf(row);
    return say(question === 'long' && seconds ? `${q.title}: ${sayLength(seconds)}` : q.title, q.note, <>{act(q.yes, () => acts.tell(() => answerYes(id, question), row), 'tonal')}{drop(q.no)}</>);
  }
  if (job.state === 'failed') {
    const twice = job.tries > 1;
    const f = failureOf(failed);
    return say(f.title, twice ? FAILED_TWICE : f.kept, <>{act('Try again', () => acts.tell(() => retry(id), row), twice ? 'line' : 'tonal')}{twice && <CopyDetails row={row} step={failed} />}{drop()}</>);
  }
  return say('No song found in this lesson', 'It may teach a technique, or never show or say its chords. You can still write the chart yourself.', <>{act('Try another lesson', acts.addAnother, 'tonal')}{act('Write it myself', () => navigate(newSongPath))}{drop()}</>);
}

/** The gap a removed lesson leaves, with the way back in it. */
export function Removed({ row, undo }: { row: Row; undo: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  // The button that removed it went with its row.
  useEffect(() => button.current?.focus(), []);
  const noteId = `${rowId(row.id)}-gone`;
  return (
    <li className="flex min-h-14 min-w-0 items-center gap-3 rounded-panel pr-1.5 pl-4 shadow-[inset_0_0_0_1px_var(--sep)]">
      <span id={noteId} className="min-w-0 flex-1 truncate text-subhead text-label2">
        <s className="decoration-label3">{titleOf(row)}</s>
        <span className="sr-only"> removed</span>
      </span>
      <button ref={button} type="button" aria-describedby={noteId} onClick={undo} className="press flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-subhead font-semibold text-tint-text">
        <ArrowCounterClockwise size={17} weight="bold" aria-hidden />
        Undo
      </button>
    </li>
  );
}
