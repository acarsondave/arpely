import { Activity, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import {
  CaretDown,
  CaretRight,
  FilmStrip,
  Flame,
  FrameCorners,
  Info,
  Lightning,
  LockOpen,
  MusicNoteSimple,
  Play,
  Plus,
  Trophy,
} from '../ui/icons';
import { navigate, ROUTES } from '../app/router';
import { InstallNudge } from '../app/installEntry';
import { HeaderUtilities } from '../app/utilities';
import { chordKey, useShortcuts } from '../app/shortcuts';
import { moduleForChords, moduleOf, MODULES } from '../plan/curriculum';
import { setSessionPlan, type SessionPlan } from '../plan/session';
import { useOpening } from '../plan/useOpening';
import { storageSentence } from '../store/db';
import { library, UNDO_MS, useLibrary, type LibraryState } from '../store/library';
import { dateKey, dayOfKey, newId, runsOf, TASK_LIMIT, type Routine, type Task } from '../store/model';
import { getPref, setPref } from '../store/prefs';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { InfoTip } from '../ui/InfoTip';
import { KeyHint } from '../ui/Kbd';
import { useDesktop } from '../ui/media';
import { ChordChips } from '../ui/parts';
import { ChordTiles } from '../ui/ChordGlyph';
import { Sheet } from '../ui/overlays';
import { ContextItems, Popover } from '../ui/Popover';
import { Ring } from '../ui/Ring';
import { useDayKey } from '../app/day';
import { coachedTasks } from './coachedTasks';
import { historyOf, todayView, type TodayView } from './derive';
import { TaskPreview } from './TaskPreview';
import { AskAi, CreateRoutine, ImportRoutine, Jotter, QuickCards, QuickList, QuickSession, QuickTotal, RoutineManager, RoutineSwitcher, useQuick, type RoutineFlow } from './flows';
import { RoutineHistory } from './RoutineHistory';
import { GroupCaption, ROW_MAX, TaskRow, taskMenu, UndoRow, useAct, type RowState } from './rows';
import { AddLimit, QuickAdd } from './QuickAdd';
import { EditorSheet, InspectorEditor, type Editing } from './Editors';
import { ThemedArt } from '../ui/ThemedArt';
import { TemplateButton, TemplateRow, TemplateSheet, templateModule } from './Template';

type Flow = RoutineFlow | 'manage' | 'jotter' | 'quick' | 'template' | 'next';

const dateLine = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const dayLetter = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });

/** Hands the chosen tasks to Practice and goes there; Practice reads the plan back on arrival. */
function start(mode: SessionPlan['mode'], routine: Routine, tasks: Task[]) {
  if (tasks.length === 0) return;
  setSessionPlan({
    mode,
    routineId: routine.id,
    routineName: routine.name,
    tasks,
    // Quick's rail draws the whole routine, its unticked steps included.
    ...(mode === 'quick' ? { routine: routine.tasks } : {}),
    createdAt: Date.now(),
  });
  navigate(ROUTES.practice.path);
}

const rowState = (v: TodayView, t: Task): RowState => (v.done.has(t.id) ? 'done' : v.next?.id === t.id ? 'next' : 'open');

/** The routine's module: the furthest course module whose chords it uses. */
const moduleFor = (r: Routine) => moduleOf(moduleForChords(r.chords));
const nextModule = (r: Routine) => MODULES.find((m) => m.n === moduleFor(r).n + 1);

/** The date and the streak with its flame, in the phone's collapsed nav bar; the flame only while a streak is alive. B8 has no date. */
export function TodaySub() {
  useDayKey();
  const s = useLibrary();
  const now = new Date();
  const v = todayView(s, now);
  if (s.status === 'ready' && s.routines.length === 0) return null;
  return (
    // One line, laid out right to left so the date is the item that wraps onto the hidden second
    // line when the bar is crowded: the streak always stays whole, and the date ellipsizes until
    // it is down to an initial (min-w-10 holds "W… ·"), then drops out with its separator. The DOM
    // keeps date-then-streak for screen readers; order-first only moves the streak in the layout.
    <span className="flex h-[1lh] min-w-0 flex-row-reverse flex-wrap items-center justify-end gap-x-1.5 overflow-hidden">
      <span className="flex min-w-10 flex-[1_1_0] items-center gap-1.5">
        <span className="truncate">{dateLine.format(now)}</span>
        {v.streak > 0 && <span aria-hidden>·</span>}
      </span>
      {v.streak > 0 && (
        <span className="order-first flex shrink-0 items-center gap-1.5">
          <Flame size={15} weight="fill" className="text-tint" aria-hidden />
          <span className="num font-semibold text-label">{v.streak}</span>
          <span className="sr-only">day streak</span>
        </span>
      )}
    </span>
  );
}

/** State shared by both layouts: which flow is open, what is being edited, and the action errors. */
function useToday() {
  const s = useLibrary();
  const [flow, setFlow] = useState<Flow | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [switcher, setSwitcher] = useState<HTMLElement | null>(null);
  const [adding, setAdding] = useState(false);
  const { error, act } = useAct();
  // A tab left open overnight moves to the new day: ticks clear and the streak updates.
  useDayKey();
  const v = todayView(s, new Date());
  // Quick, while open, loads its own.
  useOpening(flow === 'quick' ? undefined : coachedTasks(v)[0]);
  const close = () => setFlow(null);
  // The end-of-day jotter opens by itself once a day, the moment the last task is ticked (or on the
  // first visit after a session that finished the day). Closing it records the day.
  const today = dateKey(new Date());
  const complete = s.status === 'ready' && !!v.routine?.tasks.length && v.routine.tasks.every((t) => v.done.has(t.id));
  // Closing never waits on the write: a failed record must not trap the sheet open. The error then
  // shows on Today, and the sheet stays closed for the rest of this visit.
  const [closedOn, setClosedOn] = useState<string | null>(null);
  const jotter = flow === 'jotter' || (flow === null && complete && s.jotterOffered !== today && closedOn !== today);
  const closeJotter = () => {
    setClosedOn(today);
    close();
    void act(library.offerJotter(), 'Today’s note');
  };
  const overlays = (
    <>
      <RoutineSwitcher anchor={switcher} onClose={() => setSwitcher(null)} onNew={() => setFlow('create')} onManage={() => setFlow('manage')} />
      <RoutineManager open={flow === 'manage'} onClose={close} onFlow={setFlow} />
      <CreateRoutine open={flow === 'create'} onClose={close} first={s.routines.length === 0} />
      <ImportRoutine open={flow === 'import'} onClose={close} />
      {v.routine && <AskAi open={flow === 'ai'} onClose={close} routine={v.routine} />}
      <RoutineHistory open={flow === 'history'} onClose={close} />
      <TemplateSheet open={flow === 'template'} onClose={close} s={s} routine={v.routine} />
      <TemplateSheet open={flow === 'next'} onClose={close} s={s} routine={null} from={v.routine ? nextModule(v.routine)?.n : undefined} />
      {jotter && (
        <Jotter open onClose={closeJotter} note={v.note} minutes={v.week.find((d) => d.today)?.minutes ?? 0} tasks={v.done.size} askFilm={s.film === null} />
      )}
    </>
  );
  return {
    s,
    v,
    flow,
    setFlow,
    editing,
    setEditing,
    switcher,
    setSwitcher,
    adding,
    setAdding,
    error,
    act,
    overlays,
  };
}

/* ------------------------------------------------------------------ shared states */

function Failed({ error }: { error: unknown }) {
  return (
    <EmptyState icon={<Info size={28} />} title="Your routines didn’t load" action={<Button onClick={() => void library.load()}>Try again</Button>}>
      {storageSentence(error, 'Arpely')}
    </EmptyState>
  );
}

/** B8: nothing to practise yet. */
function NoRoutine({ desk, onNew, onTemplate, onImport }: { desk: boolean; onNew: () => void; onTemplate: () => void; onImport: () => void }) {
  return (
    // Phone: px-2 on the shell's px-4 makes a 24px edge, so the 320px buttons fit whole.
    <div className={`flex flex-col items-center text-center ${desk ? 'max-w-md px-6' : 'mt-14 px-2'}`}>
      {/* Grab3D's metronome (CC0, docs/ASSETS.md): practice, waiting for its first routine. */}
      <ThemedArt file="metronome" className={`block aspect-[418/384] ${desk ? 'h-32' : 'h-28'}`} />
      {/* A flex row: a narrow screen wraps the phrase inside its own box and the tip stays beside it. */}
      <h2 className={`flex items-center gap-1 font-bold ${desk ? 'mt-7 text-title1 tracking-tight' : 'mt-6 text-title2'}`}>
        Start your first routine
        <InfoTip text="A routine is the set of things you practise in a session. You can have several and switch between them." />
      </h2>
      {desk ? (
        <KeyHint label="New routine" keys={['N']} side="bottom" className="mt-7 w-full max-w-xs">
          <Button data-focus-home size="sm" className="w-full shadow-none!" onClick={onNew}>
            <Plus size={18} weight="bold" aria-hidden />
            New routine
          </Button>
        </KeyHint>
      ) : (
        <Button data-focus-home className="mt-6 w-full max-w-xs shadow-none" onClick={onNew}>
          <Plus size={18} weight="bold" aria-hidden />
          New routine
        </Button>
      )}
      <TemplateButton desk={desk} onOpen={onTemplate} />
      <button
        type="button"
        onClick={onImport}
        className={`press hover-fill w-full max-w-xs rounded-full text-callout font-semibold text-tint-text ${desk ? 'mt-2 h-11 px-4' : 'mt-1 h-12.5 px-5'}`}
      >
        Import tasks
      </button>
    </div>
  );
}

function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="mt-3 px-1 text-footnote text-bad">
      {error}
    </p>
  );
}

/** The routine's name as the switcher's trigger. */
function RoutineTitle({ routine, onOpen, desk, open = false }: { routine: Routine; onOpen: (el: HTMLElement) => void; desk: boolean; open?: boolean }) {
  return (
    <button
      type="button"
      data-focus-home
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={(e) => onOpen(e.currentTarget)}
      className={`press flex min-w-0 items-center rounded-xl text-left ${desk ? `-ml-2 h-12 gap-1.5 px-2 ${open ? 'is-selected' : 'hover-fill'}` : `-ml-1 max-w-full min-h-11 gap-1 pr-1.5 pl-1 ${open ? 'bg-cell2' : ''}`}`}
    >
      <span className={`font-bold tracking-tight ${desk ? 'truncate text-large leading-tight' : 'line-clamp-2 wrap-anywhere text-title2 leading-tight'}`}>{routine.name}</span>
      <CaretDown size={desk ? 20 : 18} weight="bold" className={`shrink-0 text-label2 transition-transform duration-(--dur-base) ${open ? 'rotate-180' : ''}`} aria-hidden />
    </button>
  );
}

function SectionHead({ onEdit, empty }: { onEdit: () => void; empty: boolean }) {
  return (
    <div className="mt-5 flex h-11 items-center justify-between pl-4">
      <h2 className="text-footnote font-semibold tracking-wide text-label2 uppercase">Routine</h2>
      {empty ? (
        <span className="num px-2 text-subhead text-label2">0 tasks</span>
      ) : (
        <button type="button" onClick={onEdit} className="press h-11 px-2 text-body text-tint-text">
          Edit
        </button>
      )}
    </div>
  );
}

/** An empty routine: two ways in (the first task, or a starter template) over ghost rows that fade out, showing where tasks will stack. */
function FirstTask({ desk, onAdd, template, onTemplate }: { desk: boolean; onAdd: () => void; template: number; onTemplate: () => void }) {
  const ghosts = desk ? ['opacity-36', 'opacity-24', 'opacity-14', 'opacity-7'] : ['opacity-40'];
  const button = (
    <button
      type="button"
      data-focus-home
      onClick={onAdd}
      aria-current={desk ? 'true' : undefined}
      className={`ghost-ring flex min-h-16 w-full items-center gap-3 rounded-card px-4 text-left text-body font-semibold text-tint-text ${desk ? 'is-selected' : 'press bg-cell'}`}
    >
      <span className="grid size-8.5 place-items-center rounded-[--spacing(2.5)] bg-tint text-on-tint">
        <Plus size={18} weight="bold" aria-hidden />
      </span>
      Add your first task
    </button>
  );
  return (
    <div className={`flex flex-col gap-2 ${desk ? 'min-h-0 flex-1' : ''}`}>
      {desk ? (
        <KeyHint label="Add task" keys={['A']} side="top" className="w-full shrink-0">
          {button}
        </KeyHint>
      ) : (
        button
      )}
      <TemplateRow n={template} desk={desk} onOpen={onTemplate} />
      {ghosts.map((o) => (
        <div key={o} aria-hidden className={`ghost-ring flex items-center gap-3 rounded-card pl-4 ${o} ${desk ? 'max-h-16 min-h-15 flex-[1_0_--spacing(15)]' : 'min-h-16'}`}>
          <span className="size-8.5 rounded-[--spacing(2.5)] bg-cell2" />
          <span className="h-3 w-36 rounded-full bg-cell2" />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Quick Paths */

/** Quick keeps the pick for next time, then starts it. */
function startQuick(routine: Routine, tasks: Task[]) {
  // The session starts either way and Today is gone by the time a write fails, so the console is the only place left to say so.
  void library
    .rememberQuick(
      routine.id,
      tasks.map((t) => t.id),
    )
    .catch((err: unknown) => console.error('Quick could not keep this pick for next time.', err));
  start('quick', routine, tasks);
}

/** Phone Quick: the B17 sheet. Desktop ticks in its own list instead (DeskToday). */
function QuickPaths({ s, v, routine, onClose }: { s: LibraryState; v: TodayView; routine: Routine; onClose: () => void }) {
  const q = useQuick(s, routine, v.done);
  const n = q.chosen.length;
  useOpening(q.chosen[0], 'quick');
  const go = () => startQuick(routine, q.chosen);
  useShortcuts({ Enter: n ? go : undefined, Escape: onClose }, { modal: true });
  const clear = (
    <button type="button" disabled={!q.picked.length} onClick={q.clear} className={`press h-11 px-3 text-body ${q.picked.length ? 'text-tint-text' : 'text-label3-graphic'}`}>
      Clear
    </button>
  );
  const footer = (
    <div className="flex w-full items-center gap-3">
      <QuickTotal chosen={q.chosen} />
      <Button className="w-40 shadow-none" disabled={n === 0} onClick={go}>
        <Play size={18} weight="fill" aria-hidden />
        Start
      </Button>
    </div>
  );
  return (
    <Sheet
      open
      onClose={onClose}
      title="Quick"
      tall
      lead={clear}
      heading={
        <span className="inline-flex items-center gap-1.5">
          <Lightning size={18} weight="fill" className="text-tint" aria-hidden />
          Quick
          <InfoTip text="The coached session, with only the tasks you tick. Your pick is kept for next time." />
        </span>
      }
      footer={footer}
    >
      <QuickCards routine={routine} done={v.done} q={q} />
    </Sheet>
  );
}

/* ------------------------------------------------------------------ the list */

type ListProps = {
  v: TodayView;
  s: LibraryState;
  routine: Routine;
  desk: boolean;
  selected?: string | null;
  onSelect?: (id: string) => void;
  onOpen: (t: Task) => void;
  adding: boolean;
  onAdding: (on: boolean) => void;
  /** The full editor for a new task, seeded with the name typed into quick-add. */
  onMore: (title: string) => void;
  act: (p: Promise<unknown>) => Promise<boolean>;
  onEdit: (t: Task) => void;
  /** Rows the open editor will add, shown in place (desktop). */
  preview?: Task[];
  /** The task ticked within the undo window, and what Undo does to it (desktop). */
  recent?: string | null;
  onUndo?: () => void;
};

function TaskList({ v, s, routine, desk, selected = null, onSelect, onOpen, adding, onAdding, onMore, act, onEdit, preview = [], recent = null, onUndo }: ListProps) {
  const [menu, setMenu] = useState<{ el: HTMLElement; task: Task } | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const wasAdding = useRef(adding);
  // Closing quick-add puts focus back on the row it replaced, never on <body>.
  useEffect(() => {
    if (wasAdding.current && !adding) addRef.current?.focus();
    wasAdding.current = adding;
  }, [adding]);
  const full = routine.tasks.length >= TASK_LIMIT;
  const undo = s.undo?.kind === 'task' && s.undo.routineId === routine.id ? s.undo : null;
  const runs = runsOf(routine.tasks);
  const last = routine.tasks.at(-1)?.id;
  let at = 0;
  const items: ReactNode[] = [];
  const undoRow = undo ? <UndoRow key="undo" undo={undo} label={undo.task.group ?? undo.task.title} /> : null;
  runs.forEach((run, ri) => {
    if (run.group) items.push(<GroupCaption key={`g${ri}`} name={run.group} />);
    for (const t of run.tasks) {
      if (undo && undo.index === at) items.push(undoRow);
      at++;
      items.push(
        <TaskRow
          key={t.id}
          task={t}
          state={rowState(v, t)}
          score={v.scores.get(t.id)}
          desk={desk}
          selected={selected === t.id}
          recent={recent === t.id}
          onUndo={onUndo}
          onOpen={() => (desk ? onSelect?.(t.id) : onOpen(t))}
          onStart={() => start('task', routine, [t])}
          onMenu={(el) => {
            onSelect?.(t.id);
            setMenu({ el, task: t });
          }}
        />,
      );
    }
  });
  if (undo && undo.index >= at) items.push(undoRow);
  for (const t of preview) items.push(<TaskRow key={`p${t.id}`} task={t} state="open" desk preview onOpen={() => undefined} onStart={() => undefined} onMenu={() => undefined} />);

  const empty = routine.tasks.length === 0 && !undo;
  return (
    <>
      <ul
        aria-label={`${routine.name} tasks`}
        className={`overflow-hidden rounded-card bg-cell card-edge ${desk ? 'flex min-h-0 flex-1 flex-col [&>li+li]:border-t [&>li+li]:border-sep/70' : ''}`}
      >
        {empty &&
          [0, 1].map((i) => (
            <li key={i} aria-hidden className="flex min-h-16 items-center gap-3 px-4 opacity-50">
              <span className="skel size-8 animate-none!" />
              <span className="skel h-3 w-36 animate-none!" />
            </li>
          ))}
        {items}
        {full ? (
          <AddLimit desk={desk} />
        ) : adding ? (
          <QuickAdd routine={routine} desk={desk} lastMinutes={s.quickMinutes} onClose={() => onAdding(false)} onMore={onMore} act={act} />
        ) : (
          <li className={`shrink-0 ${desk ? 'h-14' : 'hair-t'}`}>
            <KeyHint label="Add task" keys={['A']} side="top" className={desk ? 'h-full w-full' : 'w-full'}>
              <button ref={addRef} type="button" onClick={() => onAdding(true)} className={`hover-fill flex w-full items-center gap-3 text-left ${desk ? 'h-full px-4' : 'min-h-13 px-4'}`}>
                <span className="grid size-8.5 place-items-center rounded-[--spacing(2.5)] bg-cell2 text-tint-text">
                  <Plus size={18} weight="bold" aria-hidden />
                </span>
                <span className={`flex-1 text-tint-text ${desk ? 'text-callout font-semibold' : 'text-body font-medium'}`}>{empty ? 'Add your first task' : 'Add task'}</span>
              </button>
            </KeyHint>
          </li>
        )}
      </ul>
      {!desk && menu && <LiftedRow from={menu.el} task={menu.task} state={rowState(v, menu.task)} score={v.scores.get(menu.task.id)} recent={recent === menu.task.id} />}
      <Popover
        anchor={menu ? (desk ? menu.el : (menu.el.closest('li') ?? menu.el)) : null}
        onClose={() => setMenu(null)}
        label={`${menu?.task.title ?? ''} actions`}
        role="menu"
        scrim={!desk}
        raised={desk ? 'desk' : 'phone'}
        align={desk ? 'end' : 'start'}
        gap={desk ? 4 : 10}
        width={desk ? 232 : 250}
      >
        {menu && (
          <ContextItems
            desk={desk}
            onClose={() => setMenu(null)}
            items={taskMenu({
              task: menu.task,
              done: v.done.has(menu.task.id),
              first: routine.tasks[0]?.id === menu.task.id,
              last: last === menu.task.id,
              routineId: routine.id,
              desk,
              onEdit: () => onEdit(menu.task),
              act: (p) => void act(p),
            })}
          />
        )}
      </Popover>
    </>
  );
}

/* ------------------------------------------------------------------ phone */

/**
 * The long-pressed row, drawn again above the scrim at the same place in menu material, popping in from its
 * centre: the list itself sits inside the page's masked scroll area, so the real row can't rise above a layer outside it.
 */
function LiftedRow({ from, task, state, score, recent }: { from: HTMLElement; task: Task; state: RowState; score: Parameters<typeof TaskRow>[0]['score']; recent: boolean }) {
  const box = (from.closest('li') ?? from).getBoundingClientRect();
  return createPortal(
    <ul aria-hidden className="pop pop-menu menu-in pointer-events-none fixed z-45 overflow-hidden rounded-card" style={{ top: box.top, left: box.left, width: box.width, ['--origin' as string]: 'center' }}>
      <TaskRow task={task} state={state} score={score} recent={recent} desk={false} lifted onOpen={() => undefined} onStart={() => undefined} onMenu={() => undefined} />
    </ul>,
    document.body,
  );
}

function PhoneToday() {
  const t = useToday();
  const { s, v } = t;
  if (s.status === 'failed') return <Failed error={s.error} />;
  const routine = v.routine;
  // Quick-add and the undo row live in the list, so either brings it back.
  const empty = !!routine && routine.tasks.length === 0 && !t.adding && !s.undo;
  return (
    <>
      {!routine ? (
        <NoRoutine desk={false} onNew={() => t.setFlow('create')} onTemplate={() => t.setFlow('template')} onImport={() => t.setFlow('import')} />
      ) : (
        <>
          <InstallNudge />
          <section aria-label="Today’s session" className="mt-1 mb-2 overflow-hidden rounded-panel bg-cell card-edge">
            <div className="flex items-center gap-4 p-4">
              <Ring size={92} stroke={9} value={v.secondsTotal ? 1 - v.secondsLeft / v.secondsTotal : 0}>
                {empty ? (
                  <span className="block num text-title1 leading-none font-bold text-label3-graphic" role="img" aria-label="No tasks yet">
                    0
                  </span>
                ) : (
                  <span className="flex flex-col items-center text-center leading-none">
                    <span className="num text-title1 font-bold">{Math.ceil(v.secondsLeft / 60)}</span>
                    <span className="mt-0.5 text-footnote text-label2">min left</span>
                  </span>
                )}
              </Ring>
              <div className="min-w-0 flex-1">
                <RoutineTitle routine={routine} desk={false} open={t.switcher !== null} onOpen={t.setSwitcher} />
                {routine.chords.length > 0 && <div className="mt-1.5"><ChordTiles names={routine.chords} /></div>}
              </div>
            </div>
            {/* No side padding on the pair: with the shared 20px, Start Coached cannot hold its label at 320px. The phone hero's primary has no glow (the desktop one does). */}
            {/* Nothing to start yet: the pair returns with the first task. */}
            {!empty && (
              <div className="flex gap-3 px-4 pb-4">
                <Button className="flex-[1.35] px-0! whitespace-nowrap shadow-none!" onClick={() => start('coached', routine, coachedTasks(v))}>
                  <Play size={18} weight="fill" aria-hidden />
                  Start Coached
                </Button>
                <Button kind="tonal" className="flex-1 px-0!" onClick={() => t.setFlow('quick')}>
                  <Lightning size={18} weight="fill" aria-hidden />
                  Quick
                </Button>
              </div>
            )}
          </section>
          <SectionHead empty={empty} onEdit={() => t.setFlow('manage')} />
          {empty ? (
            <FirstTask desk={false} onAdd={() => t.setAdding(true)} template={templateModule(s, routine)} onTemplate={() => t.setFlow('template')} />
          ) : (
          <TaskList
            v={v}
            s={s}
            routine={routine}
            desk={false}
            onOpen={(task) => t.setEditing({ routine, task })}
            onEdit={(task) => t.setEditing({ routine, task })}
            adding={t.adding}
            onAdding={t.setAdding}
            onMore={(title) => {
              t.setAdding(false);
              t.setEditing({ key: newId(), routine, title });
            }}
            act={t.act}
          />
          )}
          <ErrorNote error={t.error} />
          {!empty && <Tools desk={false} takes={s.footageTakes} />}
          {t.editing && <EditorSheet key={t.editing.task?.id ?? t.editing.key} editing={t.editing} onClose={() => t.setEditing(null)} />}
          {t.flow === 'quick' && <QuickPaths s={s} v={v} routine={routine} onClose={() => t.setFlow(null)} />}
        </>
      )}
      {t.overlays}
    </>
  );
}

/* ------------------------------------------------------------------ desktop */

function DayBand({ v }: { v: TodayView }) {
  const tasks = v.routine?.tasks ?? [];
  // A broken streak isn't shown: the screen never counts a zero at someone.
  const streak = v.streak;
  const weekMinutes = v.week.reduce((sum, d) => sum + d.minutes, 0);
  const tallest = Math.max(31, ...v.week.map((d) => d.minutes));
  return (
    <section
      aria-label="Today at a glance"
      className={`grid shrink-0 rounded-card bg-cell card-edge ${streak ? 'grid-cols-[minmax(--spacing(50),1fr)_max-content_minmax(0,1fr)]' : 'grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)]'}`}
    >
      <div className="flex flex-col justify-center px-5 py-4">
        <p className="num flex items-baseline gap-1.5">
          <span className="text-title1 leading-none font-bold">{Math.ceil(v.secondsLeft / 60)}</span>
          <span className="text-subhead font-semibold whitespace-nowrap text-label2">min left</span>
          <span className="shrink-0 self-center">
            <InfoTip text="Estimated from the planned drills. Songs count as their full length." />
          </span>
        </p>
        <div className="mt-3 flex h-2.5 gap-0.75" aria-hidden>
          {tasks.map((t) => (
            <span key={t.id} className={`rounded-full ${v.done.has(t.id) ? 'bg-tint' : 'bg-cell2'}`} style={{ flexGrow: Math.max(1, Math.round(t.seconds / 60)) }} />
          ))}
        </div>
      </div>
      {streak > 0 && (
        <div className="flex items-center gap-2 border-l border-sep px-5 py-4">
          <Flame size={22} weight="fill" className="text-tint" aria-hidden />
          <span className="num text-title1 leading-none font-bold" role="img" aria-label={`${v.streak} day streak`}>
            {v.streak}
          </span>
          <span className="num ml-2 flex h-7 items-center gap-1 rounded-full bg-cell2 px-2.5 text-footnote font-semibold text-label2" role="img" aria-label={`Best ${v.best} days`}>
            <Trophy size={14} weight="fill" aria-hidden />
            {v.best}
          </span>
        </div>
      )}
      <div className="flex flex-col justify-center border-l border-sep px-5 py-3">
        <p className="mb-1 flex items-baseline justify-between">
          <span className="text-subhead font-semibold">This week</span>
          <span className="num text-subhead text-label2">
            <b className="font-semibold text-label">{weekMinutes}</b> min
          </span>
        </p>
        <ol className="grid grid-cols-7 gap-2">
          {v.week.map((d) => {
            const date = dayOfKey(d.date);
            return (
              <li key={d.date} className="flex flex-col items-center gap-1" aria-label={`${dateLine.format(date)}: ${d.minutes} min`}>
                <span className="num text-footnote font-semibold text-label2" style={{ visibility: d.minutes ? 'visible' : 'hidden' }}>
                  {d.minutes}
                </span>
                <span className="relative h-7.5 w-full overflow-hidden rounded-md bg-cell2">
                  <span
                    className={`absolute inset-x-0 bottom-0 rounded-md ${d.today ? 'bg-tint' : 'bg-[color-mix(in_oklab,var(--tint)_55%,var(--cell2))]'}`}
                    style={{ height: `${(d.minutes / tallest) * 100}%` }}
                  />
                </span>
                <span className={`text-footnote ${d.today ? 'font-bold text-tint-text' : 'text-label2'}`}>{dayLetter.format(date)}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** Below the list: the next course module and its new chords. */
function NextModule({ routine, onPreview }: { routine: Routine; onPreview: () => void }) {
  const next = nextModule(routine);
  const n = next?.n ?? 0;
  // The padlock lifts the first time a module shows as unlocked, on this device, and again whenever the
  // module changes while Today is open; the pref remembers which one has lifted across app loads.
  const [lifting, setLifting] = useState(0);
  useEffect(() => {
    if (!n) return;
    let live = true;
    getPref('liftedModule').then(
      (seen) => {
        if (!live || seen === n) return;
        setLifting(n);
        // A failed write only means the lift plays once more next time.
        setPref('liftedModule', n).catch((err: unknown) => console.warn('liftedModule not saved', err));
      },
      // An unreadable pref costs the lift, nothing else; the card is drawn either way.
      (err: unknown) => console.warn('liftedModule not read', err),
    );
    return () => {
      live = false;
    };
  }, [n]);
  if (!next) return null;
  return (
    // Its floor keeps the title and up to two chips (the most any module has) on one line beside Preview. The tools (four tiles)
    // narrow to their labels first; below that the row wraps them under the card instead of squeezing it.
    <div className="flex min-w-94 flex-[999_1_0%] items-center gap-4 rounded-card bg-cell py-3 pr-3 pl-4 card-edge">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ok/15 text-ok">
        <LockOpen key={n} size={22} weight="fill" className={lifting === n ? 'fx-lift' : undefined} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-body leading-tight font-semibold">
          <span className="shrink-0 whitespace-nowrap">
            Module {next.n}
            <span className="sr-only"> unlocked</span>
          </span>
          <ChordChips names={next.chords} size="sm" />
          <InfoTip text="Your routine switches only when you accept." />
        </span>
        <span className="mt-0.5 block truncate text-subhead text-label2">{next.song?.title ?? next.title}</span>
      </span>
      <button type="button" onClick={onPreview} className="hover-lift flex h-11 shrink-0 items-center gap-1 rounded-full bg-cell2 px-4 text-subhead font-semibold">
        Preview
        <CaretRight size={14} weight="bold" aria-hidden />
      </button>
    </div>
  );
}

/** The tool launchers the tab bar doesn't hold. Notes is the note finder, not the day's note. */
function Tools({ desk, takes }: { desk: boolean; takes: number }) {
  const items = [
    // Any drill is the one way into a drill's setup outside a task.
    { label: 'Any drill', Icon: Lightning, hint: 'Practise one drill outside the routine', n: 0, go: () => navigate(ROUTES.drills.path) },
    { label: 'Notes', Icon: MusicNoteSimple, hint: 'Find notes on the neck', n: 0, go: () => navigate(`${ROUTES.drills.path}?d=finder`, { state: { fromPicker: true } }) },
    { label: 'Technique', Icon: FrameCorners, hint: 'Camera check of your hands', n: 0, go: () => navigate(ROUTES.technique.path) },
    { label: 'Footage', Icon: FilmStrip, hint: 'Your filmed sessions', n: takes, go: () => navigate(ROUTES.footage.path) },
  ] as { label: string; Icon: typeof Lightning; hint: string; n: number; go: () => void }[];
  const tile = desk
    ? 'hover-lift press flex h-17.5 min-w-20 flex-1 flex-col items-start justify-between rounded-card bg-cell px-3.5 py-2.5 card-edge desk-l:min-w-33 desk-l:px-4'
    : 'press flex min-h-18 flex-col items-start justify-between gap-2 rounded-card bg-cell p-3.5 text-left card-edge';
  return (
    <nav aria-label="Tools" className={desk ? 'flex shrink-0 grow gap-2.5' : 'mt-6 grid grid-cols-2 gap-2.5'}>
      {items.map(({ label, Icon, hint, n, go }) => {
        const button = (
          <button key={label} type="button" onClick={go} aria-label={n > 0 ? `${label}, ${n} takes` : undefined} className={tile}>
            <span className="flex w-full items-center justify-between gap-3">
              <Icon size={desk ? 22 : 24} weight="bold" className="text-tint" aria-hidden />
              {n > 0 && <span className="num text-subhead text-label2">{n}</span>}
            </span>
            <span className="text-subhead font-semibold whitespace-nowrap">{label}</span>
          </button>
        );
        return desk ? (
          <KeyHint key={label} label={hint} side="top" className="flex-1">
            {button}
          </KeyHint>
        ) : (
          button
        );
      })}
    </nav>
  );
}

function Inspector({
  routine,
  task,
  editing,
  untouched,
  onEdit,
  onCloseEditor,
  onPreview,
  onChanged,
}: {
  routine: Routine;
  task: Task | null;
  editing: Editing | null;
  untouched: boolean;
  onEdit: () => void;
  onCloseEditor: () => void;
  onPreview: (t: Task[]) => void;
  onChanged: (changed: boolean) => void;
}) {
  const s = useLibrary();
  if (editing) return <InspectorEditor key={editing.task?.id ?? editing.key} editing={editing} untouched={untouched} onClose={onCloseEditor} onPreview={onPreview} onChanged={onChanged} />;
  if (!task) return <p className="px-6 pt-8 text-body text-label2">Tasks you add appear here.</p>;
  const hist = historyOf(s, task.id, new Date());
  return (
    <div className="flex h-full flex-col">
      <div className="thin-scroll relative min-h-0 flex-1 overflow-y-auto">
        <TaskPreview key={task.id} task={task} hist={hist} onEdit={onEdit} />
      </div>
      <footer className="shrink-0 border-t border-sep px-6 py-5 short-desk:py-3">
        <KeyHint label="Start this task" keys={['↵']} side="top" className="w-full">
          <Button kind="outline" size="sm" className="w-full text-label!" onClick={() => start('task', routine, [task])}>
            <Play size={18} weight="fill" aria-hidden />
            Just this task
          </Button>
        </KeyHint>
      </footer>
    </div>
  );
}

function DeskToday() {
  const t = useToday();
  const { s, v } = t;
  const routine = v.routine;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Task[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const tasks = routine?.tasks ?? [];
  // Until a row is picked the inspector shows the task the list marks as next.
  const selected = tasks.find((x) => x.id === selectedId) ?? v.next ?? null;
  const act = (p: Promise<unknown>) => void t.act(p);
  // Quick on desktop is a mode of this page, not a dialog: the list ticks and the inspector is the session.
  const quickOn = t.flow === 'quick';
  const quick = useQuick(s, routine, v.done, quickOn);
  useOpening(quickOn ? quick.chosen[0] : undefined, 'quick');
  const toggleQuick = () => t.setFlow(quickOn ? null : 'quick');
  const startPicked = () => {
    if (routine) startQuick(routine, quick.chosen);
  };
  useShortcuts({ q: toggleQuick, Escape: toggleQuick, Enter: quick.chosen.length ? startPicked : undefined }, { modal: true, enabled: quickOn });
  // Opening Quick from its button leaves focus there, where Enter presses it closed again; on the panel, Enter starts.
  const quickPanel = useRef<HTMLDivElement>(null);
  // Closing unmounts the focused panel; hand focus back to the Quick button rather than dropping it to the page.
  const quickButton = useRef<HTMLButtonElement>(null);
  const wasQuick = useRef(quickOn);
  useEffect(() => {
    if (quickOn) quickPanel.current?.focus();
    else if (wasQuick.current) quickButton.current?.focus();
    wasQuick.current = quickOn;
  }, [quickOn]);
  // A template fill focuses its first task once the sheet closes: its opener, the template row, is gone by then.
  // library.change() publishes the new tasks before its promise resolves, so a save's close lands with or after them:
  // this waits for the close and takes the first task there then. A sheet closed before its save landed moves nothing.
  const fromTemplate = useRef(false), firstId = tasks[0]?.id;
  useEffect(() => {
    if (t.flow === 'template') fromTemplate.current = true;
    else if (fromTemplate.current) {
      fromTemplate.current = false;
      if (t.flow === null && firstId) listRef.current?.querySelector<HTMLElement>(`[data-task="${firstId}"]`)?.focus();
    }
  }, [t.flow, firstId]);
  const busy = t.flow !== null || t.switcher !== null || t.adding;
  // An empty routine opens on the new-task form; the rows it previews replace the ghosts as they would land.
  const empty = !!routine && tasks.length === 0 && !t.adding && !s.undo && preview.length === 0;
  // Discard on that standing form clears it by remounting, since closing it leaves it open.
  const [blank, setBlank] = useState(0);
  const standing: Editing | null = routine && tasks.length === 0 ? { key: `first-${routine.id}`, routine } : null;
  const editing = t.editing ?? standing;
  // Once written in, the standing form is an open editor like any other, so it stays when another routine comes up.
  const holdStanding = (changed: boolean) => {
    if (standing && editing?.key === standing.key && changed !== (t.editing !== null)) t.setEditing(changed ? standing : null);
  };
  const addFirst = () => {
    // An editor still open on another task or routine gives way to the standing form.
    if (routine && t.editing && (t.editing.task || t.editing.routine.id !== routine.id)) flushSync(() => t.setEditing(null));
    document.querySelector<HTMLElement>('[data-inspector] input')?.focus();
  };

  const select = (id: string | undefined) => {
    if (!id) return;
    setSelectedId(id);
    listRef.current?.querySelector<HTMLElement>(`[data-task="${id}"]`)?.focus();
  };
  const step = (by: 1 | -1) => {
    const at = tasks.findIndex((x) => x.id === selected?.id);
    select(tasks[at < 0 ? (by === 1 ? 0 : tasks.length - 1) : Math.min(tasks.length - 1, Math.max(0, at + by))]?.id);
  };

  useShortcuts(
    routine
      ? {
          Space: () => start('coached', routine, coachedTasks(v)),
          q: () => tasks.length && t.setFlow('quick'),
          a: () => (tasks.length === 0 ? addFirst() : tasks.length < TASK_LIMIT && t.setAdding(true)),
          t: empty ? () => t.setFlow('template') : undefined,
          ArrowDown: () => step(1),
          ArrowUp: () => step(-1),
          e: selected ? () => t.setEditing({ routine, task: selected }) : undefined,
          d: selected ? () => act(v.done.has(selected.id) ? library.clearMark(selected.id) : library.markDone([selected.id], { hand: true })) : undefined,
          Backspace: selected ? () => act(library.deleteTask(routine.id, selected.id)) : undefined,
          Delete: selected ? () => act(library.deleteTask(routine.id, selected.id)) : undefined,
        }
      : { n: () => t.setFlow('create'), t: () => t.setFlow('template') },
    { enabled: !busy && !t.editing },
  );

  // ⌥↑/⌥↓ and ⌘Z are chords, which dispatchKey leaves alone; chordKey applies the same dialog rules.
  useEffect(() => {
    if (!routine || busy || t.editing) return;
    const onKey = (e: KeyboardEvent) => {
      const k = chordKey(e);
      if ((k === 'moveUp' || k === 'moveDown') && selected) {
        e.preventDefault();
        act(library.moveTask(routine.id, selected.id, k === 'moveUp' ? -1 : 1));
      } else if (k === 'undo' && (v.recent || s.undo)) {
        // The tick Undo shows ⌘Z too, so ⌘Z takes back whichever came last: a tick or a delete.
        e.preventDefault();
        const tickAt = v.recent ? v.recent.until - UNDO_MS : -Infinity;
        if (v.recent && (!s.undo || tickAt >= s.undo.at)) act(library.clearMark(v.recent.id));
        else act(library.undo());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Nothing in the store changes when a tick's undo window closes, so render again then to drop its Undo.
  const [, expire] = useState(0);
  const undoUntil = v.recent?.until;
  useEffect(() => {
    if (undoUntil === undefined) return;
    const timer = window.setTimeout(() => expire((n) => n + 1), undoUntil - Date.now());
    return () => window.clearTimeout(timer);
  }, [undoUntil]);

  if (s.status === 'failed') return <Failed error={s.error} />;
  if (!routine) {
    return (
      <div className="thin-scroll relative flex h-full min-h-0 flex-col gap-5 overflow-y-auto px-(--pad-desk-x) pt-5 pb-6">
        <header className="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-large leading-tight font-bold tracking-tight">Today</h1>
            <p className="num mt-0.5 text-callout text-label2">{dateLine.format(new Date())}</p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <HeaderUtilities />
          </div>
        </header>
        <div className="grid min-h-0 flex-1 place-items-center pb-16">
          <NoRoutine desk onNew={() => t.setFlow('create')} onTemplate={() => t.setFlow('template')} onImport={() => t.setFlow('import')} />
        </div>
        {t.overlays}
      </div>
    );
  }
  const now = new Date();
  const listMax = 44 + 6 + (tasks.length + preview.length) * ROW_MAX + 56;
  return (
    // data-page-fixed: <main> can't scroll here at all (DeskShell); only the panes below do.
    <div data-page-fixed className="flex h-full min-h-0">
      {/* Each pane is `relative` so it holds its own sr-only text, which is absolutely placed and would spill into <main>. */}
      <div className="thin-scroll relative flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-(--pad-desk-x) pt-5 pb-6">
        <header className="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 grow">
            <div className="flex min-w-0 items-center gap-3">
              <h1 className="flex min-w-0"><RoutineTitle routine={routine} desk open={t.switcher !== null} onOpen={t.setSwitcher} /></h1>
              {routine.chords.length > 0 && (
                // Zero width: only the title sizes the header, so chips use the room the actions leave (no wrap of
                // the actions). Chips that don't fit give way to a "+n" chip, never half cut.
                <div className="h-8 w-0 min-w-0 grow overflow-hidden">
                  <ChordChips names={routine.chords} line />
                </div>
              )}
            </div>
            <p className="num mt-0.5 truncate text-callout text-label2">{dateLine.format(now)}</p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <HeaderUtilities />
            {!empty && <span className="h-7 w-px bg-sep" aria-hidden />}
            <div className={`flex shrink-0 gap-2.5 ${empty ? 'hidden' : ''}`}>
              <KeyHint label="Quick session" keys={['Q']} side="bottom">
                <Button
                  ref={quickButton}
                  kind="outline"
                  size="sm"
                  aria-pressed={quickOn}
                  className={quickOn ? 'bg-tint/15! shadow-[inset_0_0_0_2px_var(--tint)]!' : ''}
                  disabled={tasks.length === 0}
                  onClick={toggleQuick}
                >
                  <Lightning size={18} weight="fill" aria-hidden />
                  Quick
                </Button>
              </KeyHint>
              <KeyHint label="Start Coached" keys={['Space']} side="bottom">
                <Button size="sm" className="px-6 shadow-none!" disabled={tasks.length === 0} onClick={() => start('coached', routine, coachedTasks(v))}>
                  <Play size={18} weight="fill" aria-hidden />
                  Start Coached
                </Button>
              </KeyHint>
            </div>
          </div>
        </header>
        <InstallNudge desk />
        {!empty && !quickOn && <DayBand v={v} />}
        {/* The list takes the height the window has, rows growing from 60 to 84px, so tall screens are filled by the list itself. */}
        {quickOn ? (
          <QuickList routine={routine} done={v.done} q={quick} />
        ) : (
        <section aria-label="Routine" className="flex min-h-0 flex-col" style={empty ? { flex: '1 1 0' } : { flex: '1 0 auto', maxHeight: listMax }}>
          <div className="mb-1.5 flex h-11 shrink-0 items-center justify-between pl-1">
            <h2 className="text-callout font-semibold text-label2">Routine</h2>
            {empty ? (
              <span className="num px-2 text-subhead text-label2">0 tasks</span>
            ) : (
              <button type="button" onClick={() => t.setFlow('manage')} className="hover-fill h-11 rounded-full px-4 text-callout font-semibold text-tint-text">
                Edit
              </button>
            )}
          </div>
          <div ref={listRef} className="flex min-h-0 flex-1 flex-col [&>ul]:flex-1">
            {empty ? (
              <FirstTask desk onAdd={addFirst} template={templateModule(s, routine)} onTemplate={() => t.setFlow('template')} />
            ) : (
            <TaskList
              v={v}
              s={s}
              routine={routine}
              desk
              selected={selected?.id ?? null}
              onSelect={setSelectedId}
              onOpen={(task) => setSelectedId(task.id)}
              onEdit={(task) => t.setEditing({ routine, task })}
              adding={t.adding}
              onAdding={t.setAdding}
              onMore={(title) => {
                t.setAdding(false);
                t.setEditing({ key: newId(), routine, title });
              }}
              act={t.act}
              preview={preview}
              recent={v.recent?.id ?? null}
              onUndo={() => v.recent && act(library.clearMark(v.recent.id))}
            />
            )}
          </div>
        </section>
        )}
        <ErrorNote error={t.error} />
        {!empty && !quickOn && (
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <NextModule routine={routine} onPreview={() => t.setFlow('next')} />
            <Tools desk takes={s.footageTakes} />
          </div>
        )}
      </div>
      <aside
        data-inspector
        aria-label={quickOn ? 'Quick' : editing ? 'Task editor' : 'Selected task'}
        className="flex min-h-0 w-(--desk-inspector) shrink-0 flex-col border-l border-sep"
      >
        {quickOn && (
          <div ref={quickPanel} tabIndex={-1} data-focus-container className="thin-scroll relative min-h-0 flex-1 overflow-y-auto">
            <QuickSession q={quick} onStart={startPicked} onClose={toggleQuick} />
          </div>
        )}
        {/* Kept under Quick, so closing it brings back an editor with its text. */}
        <Activity mode={quickOn ? 'hidden' : 'visible'}>
        <Inspector
          key={blank}
          routine={routine}
          task={selected}
          editing={editing}
          untouched={!t.editing}
          onEdit={() => selected && t.setEditing({ routine, task: selected })}
          onCloseEditor={() => {
            t.setEditing(null);
            setBlank((n) => n + 1);
          }}
          onPreview={setPreview}
          onChanged={holdStanding}
        />
        </Activity>
      </aside>
      {t.overlays}
    </div>
  );
}

/** Today: the active routine, what is left of it, and the ways into Practice. */
export function Today() {
  return useDesktop() ? <DeskToday /> : <PhoneToday />;
}
