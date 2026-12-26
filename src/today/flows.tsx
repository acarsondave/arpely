import { useEffect, useRef, useState } from 'react';
import { BracketsCurly, Camera, Check, CheckCircle, ClockCounterClockwise, Copy, DotsThree, Lightning, ListDashes, Lock, PencilSimple, Play, Plus, Sparkle, Trash, WarningCircle, X } from '../ui/icons';
import { cameraTrouble, openCamera, stopCamera } from '../app/camera';
import { useShortcuts } from '../app/shortcuts';
import { knownChordsOf, library, useLibrary, type LibraryState } from '../store/library';
import { clock, drillOf, exportRoutine, minutesOf, NAME_MAX, parseImport, quickSelection, runsOf, type Routine, type Task } from '../store/model';
import { STARTER_CHORDS } from '../plan/curriculum';
import { Button } from '../ui/Button';
import { InfoTip } from '../ui/InfoTip';
import { KeyHint } from '../ui/Kbd';
import { CloseButton, DeskDialog, Sheet } from '../ui/overlays';
import { DrillTile, Field, Overlay } from '../ui/parts';
import { useDesktop } from '../ui/media';
import { MenuList, Popover } from '../ui/Popover';
import { Seg } from '../ui/Seg';
import { toggleGroup } from './derive';
import { ErrorLine } from './ErrorLine';
import { nameInGroup } from './nameInGroup';
import { UndoRow, useAct } from './rows';

/* ------------------------------------------------------------------ Quick Paths (B17) */

/**
 * Quick: tick the tasks for a short session. The whole row toggles, the tick sits on the right.
 * Opens with last time's picks. Desktop keeps this mounted beside its list, so
 * each time `open` turns on, or the routine changes under it, the pick starts again from what was remembered.
 */
export function useQuick(s: LibraryState, routine: Routine | null, done: ReadonlySet<string>, open = true) {
  const remembered = () => (routine ? quickSelection(routine.tasks, s.quick[routine.id], done) : []);
  const [picked, setPicked] = useState<string[]>(remembered);
  const [seen, setSeen] = useState({ open, routineId: routine?.id });
  if (open !== seen.open || routine?.id !== seen.routineId) {
    setSeen({ open, routineId: routine?.id });
    if (open) setPicked(remembered());
  }
  const chosen = (routine?.tasks ?? []).filter((t) => picked.includes(t.id));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleRun = (ids: string[]) => setPicked((p) => toggleGroup(p, ids));
  const clear = () => setPicked([]);
  return { chosen, picked, toggle, toggleRun, clear };
}
type Quick = ReturnType<typeof useQuick>;

/** The phone's B17 cards: neighbours in one lane share a card, a split task gets its own card with its name and All on top. */
export function QuickCards({ routine, done, q }: { routine: Routine; done: ReadonlySet<string>; q: Quick }) {
  return (
    <div role="group" aria-label={`Tasks in ${routine.name}`} className="flex flex-col gap-3 pt-1">
      {cardsOf(routine.tasks).map((card, ci) => (
        <QuickCard key={ci} {...card} picked={q.picked} done={done} toggle={q.toggle} toggleRun={q.toggleRun} />
      ))}
    </div>
  );
}

/** "N tasks · M min", or nothing on screen (only for screen readers) while none are ticked. */
export function QuickTotal({ chosen }: { chosen: Task[] }) {
  const n = chosen.length;
  return (
    <span className="num min-w-0 flex-1 text-callout text-label2" aria-live="polite">
      {n ? (
        <>
          <b className="font-semibold text-label">{n}</b> {n === 1 ? 'task' : 'tasks'} · <span className="whitespace-nowrap"><b className="font-semibold text-label">{minutesOf(chosen)}</b> min</span>
        </>
      ) : (
        <span className="sr-only">Nothing chosen</span>
      )}
    </span>
  );
}

/* Desktop rows run 52 to 72px with the window. */
const QUICK_ROW = 'flex min-h-13 max-h-18 flex-[1_0_--spacing(13)] items-center gap-3';
/** The heading (44 + 6 below it) and every row at its 72px cap: the list never stretches past its rows. */
const quickListMax = (rows: number) => 50 + rows * 72;

/**
 * Desktop Quick: the routine list itself turns into the picker. Every task gets a tick (done ones
 * too, keeping their Done pill), a split task's heading gets All, the section heading gets Clear.
 */
export function QuickList({ routine, done, q }: { routine: Routine; done: ReadonlySet<string>; q: Quick }) {
  const runs = runsOf(routine.tasks);
  let n = 0;
  return (
    <section aria-label={`Tasks in ${routine.name}`} className="flex min-h-0 flex-col" style={{ flex: '1 0 auto', maxHeight: quickListMax(routine.tasks.length + runs.filter((r) => r.group).length) }}>
      <div className="mb-1.5 flex h-11 shrink-0 items-center justify-between pl-1">
        <h2 className="text-callout font-semibold text-label2">Routine</h2>
        <button type="button" disabled={!q.picked.length} onClick={q.clear} className={`hover-fill h-11 rounded-full px-4 text-callout font-semibold ${q.picked.length ? 'text-tint-text' : 'text-label3-graphic'}`}>
          Clear
        </button>
      </div>
      <div role="group" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card bg-cell card-edge">
        {runs.map((run, ri) => {
          const ids = run.tasks.map((t) => t.id);
          const all = ids.every((id) => q.picked.includes(id));
          const lead = run.tasks[0];
          const head = run.group && (
            <div key={`g${ri}`} className={`${QUICK_ROW} border-t border-sep/70 pr-2 pl-4`}>
              {lead && <DrillTile drill={lead.drill} size={30} />}
              <span className="flex-1 text-callout font-semibold text-label2">{run.group}</span>
              <button type="button" aria-label={`${all ? 'Clear' : 'All of'} ${run.group}`} onClick={() => q.toggleRun(ids)} className="hover-fill h-11 min-w-11 rounded-full px-4 text-subhead font-semibold text-tint-text">
                {all ? 'Clear' : 'All'}
              </button>
            </div>
          );
          return [
            head,
            ...run.tasks.map((t) => {
              const on = q.picked.includes(t.id);
              const first = n++ === 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => q.toggle(t.id)}
                  className={`hover-fill ${QUICK_ROW} w-full pr-4 text-left focus-visible:-outline-offset-2! ${run.group ? 'pl-14.5' : 'pl-4'} ${first ? '' : 'border-t border-sep/70'}`}
                >
                  {!run.group && <DrillTile drill={t.drill} size={30} />}
                  <span className={`my-2 line-clamp-2 min-w-0 flex-1 break-words text-body leading-tight ${done.has(t.id) ? 'text-label2' : ''}`}>{nameInGroup(t)}</span>
                  {done.has(t.id) && <span className="shrink-0 rounded-full bg-ok-bg px-2.5 py-0.5 text-footnote font-semibold text-ok">Done</span>}
                  <span className="num w-14 shrink-0 text-right text-subhead text-label2">{minutes(t.seconds)}</span>
                  <span className="tick" data-on={on} aria-hidden>
                    {on && <Check size={15} weight="bold" />}
                  </span>
                </button>
              );
            }),
          ];
        })}
      </div>
    </section>
  );
}

/** Desktop Quick's inspector: the picked tasks in session order, numbered, and Start. */
export function QuickSession({ q, onStart, onClose }: { q: Quick; onStart: () => void; onClose: () => void }) {
  return (
    <div className="flex min-h-full flex-col gap-4 px-6 pt-4 pb-6">
      <div className="flex min-h-12 items-center justify-between">
        <h2 className="flex items-center gap-2 text-title2 font-bold tracking-tight">
          <Lightning size={22} weight="fill" className="text-tint" aria-hidden />
          Quick
          <InfoTip text="The coached session, with only the tasks you tick. Your pick is kept for next time." />
        </h2>
        <KeyHint label="Close" keys={['Esc']} side="left">
          <CloseButton onClick={onClose} />
        </KeyHint>
      </div>
      {q.chosen.length ? (
        <ol aria-label="Session order" className="overflow-hidden rounded-card bg-cell card-edge">
          {q.chosen.map((t, i) => (
            <li key={t.id} className={`flex min-h-13 items-center gap-3 px-4 ${i ? 'border-t border-sep/70' : ''}`}>
              <span className="num w-5 text-subhead text-label2">{i + 1}</span>
              <DrillTile drill={t.drill} size={28} />
              <span className="my-2 line-clamp-2 min-w-0 flex-1 break-words text-callout leading-tight">{t.title}</span>
              <span className="num shrink-0 text-subhead text-label2">{minutes(t.seconds)}</span>
            </li>
          ))}
        </ol>
      ) : (
        // Where the picked tasks will line up, fading out.
        <div aria-hidden className="flex flex-col gap-2">
          {['opacity-50', 'opacity-30', 'opacity-15'].map((o) => (
            <div key={o} className={`ghost-ring h-13 rounded-card ${o}`} />
          ))}
        </div>
      )}
      <div className="flex items-center gap-4 pl-1">
        <QuickTotal chosen={q.chosen} />
        <KeyHint label="Start" keys={['↵']} side="top">
          <Button size="sm" className="w-40 shadow-none!" disabled={!q.chosen.length} onClick={onStart}>
            <Play size={18} weight="fill" aria-hidden />
            Start
          </Button>
        </KeyHint>
      </div>
    </div>
  );
}

/** Runs of a split task stay whole; ungrouped neighbours merge while they share a lane. */
function cardsOf(tasks: readonly Task[]) {
  const cards: { group: string | null; drill: Task['drill']; tasks: Task[] }[] = [];
  for (const run of runsOf(tasks)) {
    const head = run.tasks[0];
    if (!head) continue;
    const last = cards.at(-1);
    if (!run.group && last && !last.group && drillOf(last.drill).lane === drillOf(head.drill).lane) last.tasks.push(...run.tasks);
    else cards.push({ group: run.group, drill: head.drill, tasks: [...run.tasks] });
  }
  return cards;
}

/** B17 lists whole minutes; the session itself keeps the seconds. */
const minutes = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} min`;

function QuickCard({
  group,
  drill,
  tasks,
  picked,
  done,
  toggle,
  toggleRun,
}: {
  group: string | null;
  drill: Task['drill'];
  tasks: Task[];
  picked: string[];
  done: ReadonlySet<string>;
  toggle: (id: string) => void;
  toggleRun: (ids: string[]) => void;
}) {
  const ids = tasks.map((t) => t.id);
  const all = ids.every((id) => picked.includes(id));
  return (
    <div className="overflow-hidden rounded-card bg-(--sheet-cell)">
      {group && (
        <div className="flex min-h-12 items-center gap-3 pr-1.5 pl-4 slim-phone:gap-2">
          <DrillTile drill={drill} size={26} />
          <span className="flex-1 text-subhead font-semibold text-label2">{group}</span>
          <button type="button" aria-label={`${all ? 'Clear' : 'All of'} ${group}`} onClick={() => toggleRun(ids)} className="press h-11 min-w-11 px-3 text-subhead font-semibold text-tint-text">
            {all ? 'Clear' : 'All'}
          </button>
        </div>
      )}
      {tasks.map((t, i) => {
        const on = picked.includes(t.id);
        return (
          <button
            key={t.id}
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={() => toggle(t.id)}
            className={`hover-fill flex min-h-13 w-full items-center gap-3 pr-4 text-left slim-phone:gap-2 ${group ? 'pl-13.5 slim-phone:pl-12.5' : 'pl-4'} ${i || group ? 'hair-t' : ''}`}
          >
            {!group && <DrillTile drill={t.drill} size={26} />}
            <span className={`my-2 line-clamp-2 min-w-0 flex-1 break-words text-body leading-tight ${done.has(t.id) ? 'text-label2' : ''}`}>{nameInGroup(t)}</span>
            {done.has(t.id) && <span className="shrink-0 rounded-full bg-ok-bg px-2 py-0.5 text-footnote font-semibold text-ok">Done</span>}
            <span className="num w-12 shrink-0 text-right text-subhead text-label2 slim-phone:w-auto">{minutes(t.seconds)}</span>
            <span className="tick" data-on={on} aria-hidden>
              {on && <Check size={15} weight="bold" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ Routine switcher */

/**
 * Every routine with its length, the current one ticked; New and Manage under a hairline. Not MenuList: the
 * switcher has a tick column and a length per row, which the shared menu has no slot for.
 */
export function RoutineSwitcher({ anchor, onClose, onNew, onManage }: { anchor: HTMLElement | null; onClose: () => void; onNew: () => void; onManage: () => void }) {
  const s = useLibrary();
  const desk = useDesktop();
  const { error, act } = useAct();
  const item = desk ? 'hover-fill flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 text-left text-callout' : 'hover-fill flex min-h-13 w-full items-center gap-3 px-4 text-left text-body';
  const choose = (run: () => void) => () => {
    onClose();
    run();
  };
  // Switching can fail to save; the menu stays open on failure so its error line can say so.
  const use = (id: string) => () => void act(library.setActive(id)).then((ok) => ok && onClose());
  return (
    <Popover anchor={anchor} onClose={onClose} label="Routines" role="menu" width={desk ? 340 : 320} gap={6} edge={8} raised={desk ? 'desk' : 'phone'}>
      <div className={desk ? 'p-1.5' : ''}>
        <div className={desk ? '' : 'py-1'}>
          {s.routines.map((r) => (
            <button key={r.id} type="button" role="menuitemradio" aria-checked={r.id === s.active} onClick={use(r.id)} className={item}>
              <span className="grid w-5 shrink-0 place-items-center text-tint-text" aria-hidden>
                {r.id === s.active && <Check size={18} weight="bold" />}
              </span>
              <span className={`my-2 line-clamp-2 min-w-0 flex-1 leading-tight break-words ${r.id === s.active ? 'font-semibold' : ''}`}>{r.name}</span>
              <span className="num shrink-0 text-subhead text-label2">{minutesOf(r.tasks)} min</span>
            </button>
          ))}
        </div>
        {desk && <div className="mx-2 my-1 h-px bg-sep" role="separator" />}
        <div className={desk ? '' : 'hair-t py-1'}>
          <button type="button" role="menuitem" onClick={choose(onNew)} className={`${item} text-tint-text`}>
            <Plus size={desk ? 18 : 20} className="w-5" aria-hidden />
            New routine
          </button>
          <button type="button" role="menuitem" onClick={choose(onManage)} className={`${item} text-tint-text`}>
            <ListDashes size={desk ? 18 : 20} className="w-5" aria-hidden />
            Manage routines
          </button>
        </div>
      </div>
      {error && <div className="px-4 pb-3">{<ErrorLine>{error}</ErrorLine>}</div>}
    </Popover>
  );
}

/* ------------------------------------------------------------------ Routine manager (B19) */

export type RoutineFlow = 'create' | 'import' | 'ai' | 'history';

/**
 * The manager's chord chips (B19): the open chords the drills cover, in a fixed order so chips never
 * move as they toggle. A routine's chords outside the set follow it, so they can still be removed.
 */
const VOCAB = ['G', 'C', 'D', 'Em', 'Am', 'E', 'A', 'Dm', 'Fmaj7'];
const vocabOf = (known: readonly string[]) => [...VOCAB, ...known.filter((c) => !VOCAB.includes(c))];
const tasksLine = (r: Routine) => `${r.tasks.length} ${r.tasks.length === 1 ? 'task' : 'tasks'} · ${minutesOf(r.tasks)} min`;

type ManagerProps = { open: boolean; onClose: () => void; onFlow: (f: RoutineFlow) => void };

/** State both forms share: the row being renamed, the row asking to be deleted, the row menu. */
function useManager(onFlow: ManagerProps['onFlow']) {
  const s = useLibrary();
  const { error, act } = useAct();
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ el: HTMLElement; r: Routine } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const single = s.routines.length === 1;
  const active = s.routines.find((r) => r.id === s.active);

  const copy = async (r: Routine) => {
    try {
      await navigator.clipboard.writeText(exportRoutine(r));
      setCopied(r.id);
    } catch {
      setCopied(null);
      void act(Promise.reject(new Error('This browser didn’t allow copying. Use Edit with AI to see the text and select it.')));
    }
  };
  const rename = (r: Routine) => setRenaming({ id: r.id, name: r.name });
  const saveName = () => {
    if (!renaming?.name.trim()) return;
    void act(library.renameRoutine(renaming.id, renaming.name)).then((ok) => ok && setRenaming(null));
  };
  const remove = (id: string) => void act(library.deleteRoutine(id)).then(() => setConfirm(null));
  // Edit with AI works on the active routine.
  const ai = (r: Routine) => void act(library.setActive(r.id)).then((ok) => ok && onFlow('ai'));

  // R and ⌫ act on the active routine, so only its menu shows those keycaps.
  const menuItems = (r: Routine, desk: boolean) => {
    const keyed = desk && r.id === s.active;
    return [
      [
        { label: 'Rename', icon: <PencilSimple size={18} />, keys: keyed ? 'R' : undefined, run: () => rename(r) },
        { label: 'Edit with AI', icon: <Sparkle size={18} />, run: () => ai(r) },
        { label: 'Copy as JSON', icon: <Copy size={18} />, run: () => void copy(r) },
      ],
      desk
        ? [{ label: 'Delete', icon: <Trash size={18} />, keys: keyed ? '⌫' : undefined, danger: true, unavailable: single ? 'Your only routine' : undefined, run: () => setConfirm(r.id) }]
        : [],
    ];
  };
  const status = (
    <>
      {copied && (
        <p role="status" className="mt-3 px-1 text-footnote text-label2">
          Copied {s.routines.find((r) => r.id === copied)?.name} as JSON.
        </p>
      )}
      {error && (
        <div className="mt-3 px-1">
          <ErrorLine>{error}</ErrorLine>
        </div>
      )}
    </>
  );
  return { s, act, renaming, setRenaming, saveName, confirm, setConfirm, remove, menu, setMenu, menuItems, single, active, known: knownChordsOf(s), status };
}

type Manager = ReturnType<typeof useManager>;

export function RoutineManager(p: ManagerProps) {
  const desk = useDesktop();
  const m = useManager(p.onFlow);
  return desk ? <DeskManager {...p} m={m} /> : <PhoneManager {...p} m={m} />;
}

/**
 * Rename and Delete take over a routine's row; when they close, focus goes back to that row (or, once it is
 * deleted, to the routine in use) instead of falling to <body>. Focus already moved elsewhere is left alone.
 */
function useFocusRowAfter(id: string) {
  useEffect(
    () => () => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const row = document.querySelector<HTMLElement>(`[data-routine="${CSS.escape(id)}"]`) ?? document.querySelector<HTMLElement>('[data-routine][aria-pressed="true"]');
      row?.focus();
    },
    [id],
  );
}

/** Rename in place: the row becomes the field, Cancel and Save beside it. */
function RenameRow({ m, desk, className = '' }: { m: Manager; desk: boolean; className?: string }) {
  useFocusRowAfter(m.renaming?.id ?? '');
  if (!m.renaming) return null;
  const { id, name } = m.renaming;
  const cancel = (
    <button type="button" aria-label="Cancel" onClick={() => m.setRenaming(null)} className="hover-fill grid size-11 shrink-0 place-items-center rounded-full text-label2">
      <X size={desk ? 18 : 20} weight="bold" aria-hidden />
    </button>
  );
  const save = (
    <button type="submit" aria-label="Save routine name" disabled={!name.trim()} className="press grid size-11 shrink-0 place-items-center rounded-full bg-tint text-on-tint disabled:bg-cell2 disabled:text-label3-graphic">
      <Check size={desk ? 18 : 20} weight="bold" aria-hidden />
    </button>
  );
  return (
    <form
      className={`flex min-h-16 items-center pr-1.5 ${desk ? 'gap-1.5 pl-2.5' : 'gap-2 pl-3'} ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        m.saveName();
      }}
    >
      <input
        className={`field min-w-0 flex-1 ${desk ? 'field-cell min-h-11' : ''}`}
        aria-label="Routine name"
        autoFocus
        maxLength={NAME_MAX}
        value={name}
        onChange={(e) => m.setRenaming({ id, name: e.target.value })}
        // Esc in a field never reaches the shortcut layers, so it cancels here instead of closing the dialog.
        onKeyDown={(e) => {
          if (e.key === 'Escape') m.setRenaming(null);
        }}
      />
      {desk ? (
        <>
          <KeyHint label="Cancel" keys={['Esc']}>
            {cancel}
          </KeyHint>
          <KeyHint label="Save routine name" keys={['↵']}>
            {save}
          </KeyHint>
        </>
      ) : (
        <>
          {cancel}
          {save}
        </>
      )}
    </form>
  );
}

/** Delete asks in place, on a bad wash, so the answer sits where the routine was. Cancel takes focus: it is the safe answer. */
function ConfirmRow({ m, r, desk, className = '' }: { m: Manager; r: Routine; desk: boolean; className?: string }) {
  useFocusRowAfter(r.id);
  return (
    <div role="alertdialog" aria-label={`Delete ${r.name}?`} className={`flex min-h-16 items-center gap-2 bg-bad-bg pr-1.5 pl-4 ${className}`}>
      <span className={`my-2 line-clamp-3 min-w-0 flex-1 leading-tight font-semibold break-words ${desk ? 'text-callout' : 'text-body'}`}>Delete {r.name}?</span>
      <button type="button" autoFocus onClick={() => m.setConfirm(null)} className="hover-fill h-11 shrink-0 rounded-full px-3 text-callout font-semibold text-label2">
        Cancel
      </button>
      <button type="button" onClick={() => m.remove(r.id)} className="press h-11 shrink-0 rounded-full bg-bad px-4 text-callout font-semibold text-on-bad">
        Delete
      </button>
    </div>
  );
}

/** Phone (B19): a tall sheet; each row renames and deletes itself, the active one shows its chords. */
function PhoneManager({ open, onClose, onFlow, m }: ManagerProps & { m: Manager }) {
  const { s, act } = m;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Routines"
      tall
      lead={
        <button type="button" aria-label="Earlier versions" onClick={() => onFlow('history')} className="press grid size-11 place-items-center rounded-full text-tint-text">
          <ClockCounterClockwise size={22} aria-hidden />
        </button>
      }
      footer={
        <>
          <Button kind="tonal" className="flex-1" onClick={() => onFlow('create')}>
            <Plus size={18} weight="bold" aria-hidden />
            New
          </Button>
          <Button kind="tonal" className="flex-1" onClick={() => onFlow('import')}>
            <BracketsCurly size={18} weight="bold" aria-hidden />
            Import
          </Button>
        </>
      }
    >
      {/* Plain buttons with aria-pressed: a list of routines, one of them in use, needs no arrow-key radio model. */}
      <ul aria-label="Routines" className="mt-1 overflow-hidden rounded-card bg-(--sheet-cell)">
        {s.routines.map((r, i) => {
          const on = r.id === s.active;
          return (
            <li key={r.id} className={i ? 'hair-t' : ''}>
              {m.renaming?.id === r.id ? (
                <RenameRow m={m} desk={false} />
              ) : m.confirm === r.id ? (
                <ConfirmRow m={m} r={r} desk={false} />
              ) : (
                <div className="flex min-h-16 items-center gap-2 pr-1.5">
                  <button type="button" data-routine={r.id} aria-pressed={on} onClick={() => void act(library.setActive(r.id))} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 pl-4 text-left">
                    <span className="grid w-5 shrink-0 place-items-center text-tint-text" aria-hidden>
                      {on && <Check size={18} weight="bold" />}
                    </span>
                    <span className="min-w-0 py-2">
                      <span className={`line-clamp-2 text-body leading-tight break-words ${on ? 'font-semibold' : ''}`}>{r.name}</span>
                      <span className="num block text-subhead text-label2">{tasksLine(r)}</span>
                    </span>
                  </button>
                  {/* The pencil opens Rename beside Edit with AI and Copy as JSON: the sheet has no other room for them. */}
                  <button type="button" aria-label={`Edit ${r.name}`} aria-haspopup="menu" onClick={(e) => m.setMenu({ el: e.currentTarget, r })} className="press grid size-11 shrink-0 place-items-center rounded-full text-label2">
                    <PencilSimple size={20} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={m.single ? 'Cannot delete your only routine' : `Delete ${r.name}`}
                    disabled={m.single}
                    onClick={() => m.setConfirm(r.id)}
                    className={`grid size-11 shrink-0 place-items-center rounded-full ${m.single ? 'text-label3 opacity-50' : 'press text-label2'}`}
                  >
                    <Trash size={20} aria-hidden />
                  </button>
                </div>
              )}
              {on && m.renaming?.id !== r.id && (
                <div className="pr-4 pb-3 pl-12">
                  <div className="mb-1.5 flex items-center gap-1 text-footnote font-semibold text-label2">
                    Chords you know
                    <InfoTip text="Drills draw from these chords." />
                  </div>
                  <ChordPicker options={vocabOf(m.known)} chords={m.known} onChange={(next) => void act(library.setKnownChords(next))} />
                </div>
              )}
            </li>
          );
        })}
        {s.undo?.kind === 'routine' && <UndoRow undo={s.undo} label={s.undo.routine.name} />}
      </ul>
      {m.status}
      <Popover anchor={m.menu?.el ?? null} onClose={() => m.setMenu(null)} label={m.menu?.r.name ?? ''} role="menu" align="end" width={240}>
        {m.menu && <MenuList onClose={() => m.setMenu(null)} groups={m.menuItems(m.menu.r, false)} />}
      </Popover>
    </Sheet>
  );
}

/**
 * Desktop (B19): a dialog split into the routine list, on a recessed well, and the active routine's
 * detail: name, rename and delete, its chords, its tasks. Row menus hold what the detail doesn't.
 */
function DeskManager({ open, onClose, onFlow, m }: ManagerProps & { m: Manager }) {
  const { s, act, active } = m;
  const canDelete = !!active && !m.single;
  useShortcuts(
    {
      n: () => onFlow('create'),
      h: () => onFlow('history'),
      r: () => active && m.setRenaming({ id: active.id, name: active.name }),
      Backspace: () => active && !m.single && m.setConfirm(active.id),
    },
    { enabled: open && !m.renaming },
  );
  return (
    <DeskDialog
      open={open}
      onClose={onClose}
      title="Routines"
      size="lg"
      footer={
        <>
          <KeyHint label="Earlier versions" keys={['H']} className="mr-auto -ml-2">
            <button type="button" aria-label="Earlier versions" onClick={() => onFlow('history')} className="hover-fill grid size-11 place-items-center rounded-full text-tint-text">
              <ClockCounterClockwise size={22} aria-hidden />
            </button>
          </KeyHint>
          <KeyHint label="Import">
            <Button kind="tonal" size="sm" onClick={() => onFlow('import')}>
              <BracketsCurly size={18} weight="bold" aria-hidden />
              Import
            </Button>
          </KeyHint>
          <KeyHint label="New routine" keys={['N']}>
            <Button size="sm" className="shadow-none" onClick={() => onFlow('create')}>
              <Plus size={18} weight="bold" aria-hidden />
              New
            </Button>
          </KeyHint>
        </>
      }
    >
      <div className="flex h-(--desk-manager-h)">
        <ul aria-label="Routines" className="thin-scroll w-80 shrink-0 overflow-y-auto border-r border-sep bg-(--desk-well)">
          {s.routines.map((r, i) => {
            const on = r.id === s.active;
            // The divider sits inside each row's 64px, so rows don't drift a pixel apiece.
            const sep = i ? 'border-t border-sep/70' : '';
            return (
              <li key={r.id}>
                {m.renaming?.id === r.id ? (
                  <RenameRow m={m} desk className={sep} />
                ) : m.confirm === r.id ? (
                  <ConfirmRow m={m} r={r} desk className={sep} />
                ) : (
                  <div
                    className={`group flex min-h-16 items-center pr-2 ${sep} ${on ? 'is-selected' : 'hover-fill'}`}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      m.setMenu({ el: e.currentTarget, r });
                    }}
                  >
                    <button type="button" data-routine={r.id} aria-pressed={on} onClick={() => void act(library.setActive(r.id))} className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch pl-3 text-left">
                      <span className="grid w-5 shrink-0 place-items-center text-tint-text" aria-hidden>
                        {on && <Check size={18} weight="bold" />}
                      </span>
                      <span className="min-w-0 flex-1 py-2">
                        <span className={`line-clamp-2 text-callout leading-tight break-words ${on ? 'font-semibold' : ''}`}>{r.name}</span>
                        <span className="num block text-subhead text-label2">{tasksLine(r)}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`More for ${r.name}`}
                      aria-haspopup="menu"
                      onClick={(e) => m.setMenu({ el: e.currentTarget, r })}
                      className="hover-fill grid size-9 shrink-0 place-items-center rounded-full text-label2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <DotsThree size={22} weight="bold" aria-hidden />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
          {s.undo?.kind === 'routine' && <UndoRow undo={s.undo} label={s.undo.routine.name} />}
        </ul>
        {active && (
          <section aria-label={active.name} className="thin-scroll flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-7 pt-5 pb-7">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-2 text-title2 leading-tight font-bold tracking-tight break-words">{active.name}</h3>
                <div className="num mt-0.5 text-subhead text-label2">{tasksLine(active)}</div>
              </div>
              <KeyHint label={`Rename ${active.name}`} keys={['R']} side="bottom">
                <button type="button" aria-label={`Rename ${active.name}`} onClick={() => m.setRenaming({ id: active.id, name: active.name })} className="hover-fill grid size-11 place-items-center rounded-full text-label2">
                  <PencilSimple size={20} aria-hidden />
                </button>
              </KeyHint>
              <KeyHint label={canDelete ? `Delete ${active.name}` : 'Cannot delete your only routine'} keys={canDelete ? ['⌫'] : undefined} side="bottom">
                <button
                  type="button"
                  aria-label={canDelete ? `Delete ${active.name}` : 'Cannot delete your only routine'}
                  disabled={!canDelete}
                  onClick={() => m.setConfirm(active.id)}
                  className={`grid size-11 place-items-center rounded-full ${canDelete ? 'hover-fill text-label2' : 'text-label3 opacity-50'}`}
                >
                  <Trash size={20} aria-hidden />
                </button>
              </KeyHint>
            </div>
            <div>
              <div className="mb-2 flex items-center gap-1 text-subhead font-semibold text-label2">
                Chords you know
                <InfoTip text="Drills draw from these chords." />
              </div>
              <ChordPicker options={vocabOf(m.known)} chords={m.known} onChange={(next) => void act(library.setKnownChords(next))} desk />
            </div>
            <ul aria-label={`${active.name} tasks`} className="shrink-0 overflow-hidden rounded-card bg-(--desk-panel)">
              {active.tasks.map((t, i) => (
                <li key={t.id} className={`flex min-h-11 items-center gap-3 pr-4 pl-3.5 ${i ? 'border-t border-sep/70' : ''}`}>
                  <DrillTile drill={t.drill} size={28} />
                  <span className="my-2 line-clamp-2 min-w-0 flex-1 break-words text-callout leading-tight">{t.title}</span>
                  <span className="num shrink-0 text-subhead text-label2">{clock(t.seconds)}</span>
                </li>
              ))}
            </ul>
            {m.status}
          </section>
        )}
      </div>
      <Popover anchor={m.menu?.el ?? null} onClose={() => m.setMenu(null)} label={`${m.menu?.r.name ?? ''} actions`} role="menu" align="end" width={240}>
        {m.menu && <MenuList keys onClose={() => m.setMenu(null)} groups={m.menuItems(m.menu.r, true)} />}
      </Popover>
    </DeskDialog>
  );
}

/** Chord chips: the user's vocabulary in the manager, the starting set in New routine. */
function ChordPicker({ options, chords, onChange, desk = false }: { options: readonly string[]; chords: readonly string[]; onChange: (next: string[]) => void; desk?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chords you know">
      {options.map((c) => {
        const on = chords.includes(c);
        return (
          <button
            key={c}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? chords.filter((x) => x !== c) : [...chords, c])}
            className={`press num h-11 rounded-full px-3 text-callout font-semibold ${desk ? 'min-w-12' : 'min-w-11'} ${on ? 'bg-tint text-on-tint' : `text-label ${desk ? 'hover-lift bg-(--desk-panel)' : 'bg-cell2'}`}`}
          >
            {c}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ New routine (B20) */

/** The desk dialog leaves body padding to its content: inset it to the header and footer's 24px. */
const DESK_BODY = 'px-6 pt-1 pb-6';

export function CreateRoutine({ open, onClose, first = false }: { open: boolean; onClose: () => void; first?: boolean }) {
  const [name, setName] = useState('');
  const [chords, setChords] = useState<string[]>([]);
  const { error, act } = useAct();
  const desk = useDesktop();
  const save = () => {
    if (!name.trim()) return;
    void act(library.createRoutine({ name, chords }), 'The routine').then((ok) => {
      if (!ok) return;
      setName('');
      setChords([]);
      onClose();
    });
  };
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={first ? 'Your first routine' : 'New routine'}
      size="sm"
      footer={
        <Button className="w-full" disabled={!name.trim()} onClick={save}>
          Create
        </Button>
      }
    >
      <form
        className={`flex flex-col gap-5 ${desk ? DESK_BODY : ''}`}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Name">
          {/* Desktop only: on a phone the keyboard rising under the sheet's entrance shoves it and its button up. */}
          <input className="field" aria-label="Name" autoFocus={desk} maxLength={NAME_MAX} placeholder="Evening practice" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Chords you know" tip={<InfoTip text="Chord drills pick from these. You can change them later." />}>
          <ChordPicker options={STARTER_CHORDS} chords={chords} onChange={setChords} />
        </Field>
        {error && <ErrorLine>{error}</ErrorLine>}
      </form>
    </Overlay>
  );
}

/* ------------------------------------------------------------------ Import and Edit with AI */

const AI_PROMPT = `Here is my guitar practice routine as JSON. Change it as I ask below and reply with only the JSON, in the same format. Keep "minutes" as numbers. "drill" is one of: none, changes, trainer, rotation, reinforce, timing, pattern, picking, finder, circle, ear, playback, chordtype, nextchord, scales, spider, song. A "pattern" task can have its own "strum": D down, U up, - rest, eight to a 4/4 bar (D-DU-UDU); in 6/8, "68." and six (68.D-DUDU), or twelve with strums between the counts.

What I want:

`;

/** A paste box that parses as you type: the error names its line, the preview counts what it adds. */
function useImportBox(initial = '') {
  const [text, setText] = useState(initial);
  const result = text.trim() ? parseImport(text) : null;
  const lines = text.split('\n').length;
  const box = (
    <div className="relative">
      <textarea
        className="field min-h-56 resize-y py-3 font-mono text-footnote leading-relaxed"
        aria-label="Routine JSON"
        aria-invalid={result?.ok === false}
        aria-describedby="import-result"
        spellCheck={false}
        rows={Math.min(16, Math.max(8, lines))}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div id="import-result" className="mt-2 min-h-5 px-1 text-footnote">
        {result?.ok === false && (
          <span role="alert" className="text-bad">
            {result.line === null ? result.message : `Line ${result.line}: ${result.message}`}
          </span>
        )}
        {result?.ok && (
          <span className="text-label2">
            {result.tasks.length} {result.tasks.length === 1 ? 'task' : 'tasks'} · {minutesOf(result.tasks)} min
          </span>
        )}
      </div>
    </div>
  );
  return { text, setText, result, box };
}

export function ImportRoutine({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useLibrary();
  const active = s.routines.find((r) => r.id === s.active);
  const [into, setInto] = useState<'new' | 'add'>('new');
  const { result, box, setText } = useImportBox();
  const { error, act } = useAct();
  const target = active && into === 'add' ? active : null;
  const desk = useDesktop();
  const save = () => {
    if (!result?.ok) return;
    const change = target
      ? library.addTasks(target.id, result.tasks)
      : library.createRoutine({
          name: result.name ?? 'Imported',
          chords: result.chords ?? [],
          tasks: result.tasks,
        });
    void act(change, 'The import').then((ok) => {
      if (!ok) return;
      setText('');
      onClose();
    });
  };
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title="Import tasks"
      size="md"
      footer={
        <Button className="w-full" disabled={!result?.ok} onClick={save}>
          {result?.ok ? `Import ${result.tasks.length} ${result.tasks.length === 1 ? 'task' : 'tasks'}` : 'Import'}
        </Button>
      }
    >
      <div className={`flex flex-col gap-4 ${desk ? DESK_BODY : ''}`}>
        {active && (
          <Seg
            label="Import into"
            options={[
              { value: 'new', label: 'New routine' },
              { value: 'add', label: `Add to ${active.name}` },
            ]}
            value={into}
            onChange={setInto}
          />
        )}
        <Field label="JSON" tip={<InfoTip text={'An exported routine, or a list like [{ "title": "Warm-up", "minutes": 2 }].'} />}>
          {box}
        </Field>
        {error && <ErrorLine>{error}</ErrorLine>}
      </div>
    </Overlay>
  );
}

export function AskAi({ open, onClose, routine }: { open: boolean; onClose: () => void; routine: Routine }) {
  const outgoing = AI_PROMPT.replace('What I want:', `${exportRoutine(routine)}\n\nWhat I want:`);
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const desk = useDesktop();
  const { result, box, setText } = useImportBox();
  const { error, act } = useAct();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(outgoing);
      setCopied('yes');
    } catch {
      setCopied('no');
    }
  };
  const save = () => {
    if (!result?.ok) return;
    // The reply becomes a new routine beside the original, never over it (as with restore).
    void act(
      library.createRoutine({
        name: result.name ?? `${routine.name} (AI)`,
        chords: result.chords ?? routine.chords,
        tasks: result.tasks,
      }),
      'The routine',
    ).then((ok) => {
      if (!ok) return;
      setText('');
      onClose();
    });
  };
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title="Edit with AI"
      size="md"
      footer={
        <Button className="w-full" disabled={!result?.ok} onClick={save}>
          Save as new routine
        </Button>
      }
    >
      <div className={`flex flex-col gap-5 ${desk ? DESK_BODY : ''}`}>
        <Field label="1. Copy for your AI" tip={<InfoTip text="Paste it into any AI chat, add what you want changed, then paste its reply below. Nothing is sent from Arpely." />}>
          <Button kind="tonal" className="w-full" onClick={() => void copy()}>
            {copied === 'yes' ? <Check size={18} weight="bold" aria-hidden /> : <Copy size={18} aria-hidden />}
            {copied === 'yes' ? 'Copied' : `Copy ${routine.name}`}
          </Button>
          {copied === 'no' && <textarea readOnly aria-label="Text to copy" className="field mt-3 min-h-40 py-3 font-mono text-footnote" value={outgoing} onFocus={(e) => e.currentTarget.select()} />}
        </Field>
        <Field label="2. Paste the reply">{box}</Field>
        {error && <ErrorLine>{error}</ErrorLine>}
      </div>
    </Overlay>
  );
}

/* ------------------------------------------------------------------ Jotter (B18) */

/** Framing guides: where the hands go. Corners, not a fake feed. */
const GUIDES = [
  ['left-3 top-3', 'border-l-2 border-t-2'],
  ['right-3 top-3', 'border-r-2 border-t-2'],
  ['left-3 bottom-3', 'border-l-2 border-b-2'],
  ['right-3 bottom-3', 'border-r-2 border-b-2'],
];

function Cam({ stream, desk }: { stream: MediaStream | null; desk: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);
  const live = stream !== null;
  return (
    <div className={`relative w-full overflow-hidden rounded-xl bg-cam ${desk ? 'aspect-[16/10]' : 'aspect-video'}`} role="img" aria-label={live ? 'Camera preview' : 'Camera off'}>
      {live && <video ref={video} autoPlay muted playsInline className="absolute inset-0 size-full -scale-x-100 object-cover" />}
      {GUIDES.map(([p, b]) => (
        <span key={p} className={`absolute rounded-swatch ${desk ? 'size-7' : 'size-6'} ${p} ${b} ${live ? 'border-on-lane/80' : 'border-on-lane/30'}`} />
      ))}
      {live && (
        <span className={`absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-black/50 text-footnote font-semibold text-on-lane ${desk ? 'ml-9 h-7 px-2.5' : 'ml-8 h-6 px-2'}`}>
          <span className="fx-rec size-2 rounded-full bg-rec" />
          Live
        </span>
      )}
      {!live && <Camera size={desk ? 34 : 30} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-on-lane/40" aria-hidden />}
    </div>
  );
}

/**
 * The film offer: asked once (`film` is null until answered). Filming itself happens in the session; saying yes
 * opens the camera now, so the browser's question is answered here and the preview proves it works.
 */
function FilmOffer({ desk, onAnswered }: { desk: boolean; onAnswered: () => void }) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { error, act } = useAct();
  // The sheet can close while the browser is still asking: a camera that arrives after that is stopped.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);
  useEffect(() => () => void (stream && stopCamera(stream)), [stream]);
  const film = async () => {
    setBusy(true);
    try {
      const s = await openCamera();
      if (!mounted.current) return stopCamera(s);
      if (await act(library.setFilm('on'), 'Filming')) {
        setFailed(null);
        if (mounted.current) setStream(s);
        else stopCamera(s);
      } else stopCamera(s);
    } catch (e) {
      setFailed(cameraTrouble(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const decline = () => void act(library.setFilm('off'), 'Your answer').then((ok) => ok && onAnswered());
  return (
    <div className={`flex flex-col rounded-card ${desk ? 'bg-(--desk-well) p-4 [--tonal-bg:var(--desk-panel)]' : 'mt-4 bg-(--sheet-cell) p-3 [--tonal-bg:var(--cell2)]'}`}>
      <Cam stream={stream} desk={desk} />
      {failed && (
        <p role="alert" className="mt-3 flex items-start gap-2 px-1 text-subhead text-bad">
          <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden />
          <span>{failed}</span>
        </p>
      )}
      {stream ? (
        <p role="status" className={`mt-3 flex items-center gap-2 px-1 text-subhead ${desk ? 'min-h-11' : ''}`}>
          <CheckCircle size={18} weight="fill" className="shrink-0 text-ok" aria-hidden />
          Films from tomorrow
          <span className="flex-1" />
          <span className="flex items-center gap-1 text-label2">
            <Lock size={15} aria-hidden />
            This device
          </span>
        </p>
      ) : (
        <div className="mt-3 flex items-center gap-2">
          <Button kind="tonal" className="flex-1" disabled={busy} onClick={() => void film()}>
            <Camera size={18} weight="bold" aria-hidden />
            {failed ? 'Try again' : 'Film the next one'}
          </Button>
          <button type="button" className="press hover-fill flex h-11 items-center rounded-full px-4 text-callout font-semibold text-label2" onClick={decline}>
            Not this
          </button>
          <InfoTip text="Arpely heard this session. Filming lets you see your hands next time. The video stays on this device." />
        </div>
      )}
      {error && (
        <div className="mt-3">
          <ErrorLine>{error}</ErrorLine>
        </div>
      )}
    </div>
  );
}

/**
 * End of day (B18): opens by itself once every task is ticked. The note comes first; the film offer
 * sits beside it until answered. Closing it any way keeps the note.
 */
export function Jotter({ open, onClose, note, minutes, tasks, askFilm }: { open: boolean; onClose: () => void; note: string; minutes: number; tasks: number; askFilm: boolean }) {
  const desk = useDesktop();
  const [text, setText] = useState(note);
  // Read once at opening: answering "yes" sets film, and the live state must stay in view until close.
  const [film, setFilm] = useState(askFilm);
  const { error, act } = useAct();
  const done = () => {
    if (text.trim() === note.trim()) return onClose();
    void act(library.setNote(text), 'The note').then((ok) => ok && onClose());
  };
  const head = (
    <div className={`flex items-center gap-3 ${desk ? 'pb-5' : 'pt-5 pb-4'}`}>
      <span className={`fx-pop grid shrink-0 place-items-center rounded-full bg-ok text-on-lane ${desk ? 'size-12' : 'size-11'}`} aria-hidden>
        <Check size={desk ? 26 : 24} weight="bold" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className={`leading-tight font-bold ${desk ? 'text-title2 tracking-tight' : 'text-title3'}`}>Today’s practice, done</h2>
        <div className="num text-subhead text-label2">
          {minutes} min · {tasks} {tasks === 1 ? 'task' : 'tasks'}
        </div>
      </div>
    </div>
  );
  const box = (
    <textarea
      className={`field field-note ${desk ? 'flex-1' : ''}`}
      aria-label="Note for today"
      autoFocus={desk}
      rows={desk ? 2 : 4}
      maxLength={1000}
      placeholder="What clicked today? What still trips you up?"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          done();
        }
      }}
    />
  );
  const doneButton = desk ? (
    <KeyHint label="Done" keys={['⌘', '↵']} side="top">
      <Button flat size="sm" className="min-w-36 px-6!" onClick={done}>Done</Button>
    </KeyHint>
  ) : (
    <Button flat className="flex-1" onClick={done}>
      Done
    </Button>
  );
  const offerCard = film && <FilmOffer desk={desk} onAnswered={() => setFilm(false)} />;
  return (
    <Overlay open={open} onClose={done} title="Today’s practice done" bare size={film ? 'lg' : 'md'} footer={doneButton}>
      {desk ? (
        <div className={`grid gap-6 px-7 pt-7 pb-6 ${film ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : ''}`}>
          <div className="flex min-w-0 flex-col">
            {head}
            {box}
          </div>
          {offerCard}
        </div>
      ) : (
        <>
          {head}
          {box}
          {offerCard}
        </>
      )}
      {error && (
        <div className={desk ? 'px-7 pb-6' : 'mt-3'}>
          <ErrorLine>{error}</ErrorLine>
        </div>
      )}
    </Overlay>
  );
}
