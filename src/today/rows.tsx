import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowCounterClockwise, ArrowDown, ArrowUp, CaretRight, Check, CheckCircle, ChordBox, DotsThree, PencilSimple, Play, Trash, X } from '../ui/icons';
import { navigate, ROUTES } from '../app/router';
import { library, LimitError, UNDO_MS } from '../store/library';
import { storageSentence } from '../store/db';
import { CHORD_DRILLS, clock, type Task, type Undo } from '../store/model';
import { KeyHint } from '../ui/Kbd';
import { useReducedMotion } from '../ui/media';
import { DrillTile, ScoreBar } from '../ui/parts';
import type { MenuItem } from '../ui/Popover';
import { detailOf } from './derive';
import { nameInGroup } from './nameInGroup';

/** Runs a library change and keeps its failure as one sentence to show, instead of losing it. */
export function useAct() {
  const [error, setError] = useState<string | null>(null);
  // Stable, so an effect can report through it.
  const act = useCallback(async (change: Promise<unknown>, subject?: string): Promise<boolean> => {
    try {
      await change;
      setError(null);
      return true;
    } catch (err) {
      setError(err instanceof LimitError ? err.message : storageSentence(err, subject));
      return false;
    }
  }, []);
  return { error, act, clear: () => setError(null) };
}

export type RowState = 'done' | 'next' | 'open';

/** The tallest a desktop row grows to; the list's own height cap counts in these. */
export const ROW_MAX = 84;

/** The row menu's verbs (B3), the same on phone (long press) and desktop (kebab, right-click). Icons are 20 on phone, 18 on desktop. */
export function taskMenu({
  task,
  done,
  first,
  last,
  routineId,
  desk,
  onEdit,
  act,
}: {
  task: Task;
  done: boolean;
  first: boolean;
  last: boolean;
  routineId: string;
  desk: boolean;
  onEdit: () => void;
  act: (p: Promise<unknown>) => void;
}): MenuItem[] {
  const size = desk ? 18 : 20;
  return [
    done
      ? { label: 'Clear today’s record', icon: <X size={size} />, keys: 'D', run: () => act(library.clearMark(task.id)) }
      : { label: 'I did this', icon: <Check size={size} />, keys: 'D', run: () => act(library.markDone([task.id], { hand: true })) },
    { label: 'Edit task', icon: <PencilSimple size={size} />, keys: 'E', run: onEdit },
    // The drill's own setup, on the task's chords; Save writes them back.
    ...(CHORD_DRILLS.includes(task.drill)
      ? [{ label: 'Edit chords', icon: <ChordBox size={size} />, run: () => navigate(`${ROUTES.drills.path}?edit=${encodeURIComponent(routineId)}/${encodeURIComponent(task.id)}`) }]
      : []),
    { label: 'Move up', icon: <ArrowUp size={size} />, keys: '⌥↑', off: first, run: () => act(library.moveTask(routineId, task.id, -1)) },
    { label: 'Move down', icon: <ArrowDown size={size} />, keys: '⌥↓', off: last, run: () => act(library.moveTask(routineId, task.id, 1)) },
    { label: 'Delete task', icon: <Trash size={size} />, keys: '⌫', danger: true, run: () => act(library.deleteTask(routineId, task.id)) },
  ];
}

const LONG_PRESS_MS = 480;
/** How far a finger may wander while holding before it counts as a scroll or drag, as on iOS. */
const LONG_PRESS_SLOP = 10;

/** Opens the row menu on a held press, as iOS does; moving past the slop cancels it so scrolling never triggers it. */
function useLongPress(open: (el: HTMLElement) => void) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const from = useRef({ x: 0, y: 0 });
  const cancel = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => cancel, []);
  return {
    fired,
    handlers: {
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerType === 'mouse') return;
        fired.current = false;
        from.current = { x: e.clientX, y: e.clientY };
        const el = e.currentTarget;
        timer.current = window.setTimeout(() => {
          fired.current = true;
          open(el);
        }, LONG_PRESS_MS);
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        if (Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > LONG_PRESS_SLOP) cancel();
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
        e.preventDefault();
        cancel();
        open(e.currentTarget);
      },
    },
  };
}

type RowProps = {
  task: Task;
  /** What today's drill measured; the done row shows it in place of the task's detail. */
  score?: { text: string; fill: number };
  state: RowState;
  desk: boolean;
  selected?: boolean;
  /** The copy drawn above the scrim while the row's menu is open (phone): no separator under it. */
  lifted?: boolean;
  onOpen: () => void;
  onStart: () => void;
  onMenu: (anchor: HTMLElement) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void;
  /** A save in the open editor will put this row here (desktop preview). */
  preview?: boolean;
  /** Ticked a moment ago: the row offers Undo (desktop). */
  recent?: boolean;
  onUndo?: () => void;
};

/** One task: tile, title, what it says under it, and its length or today's tick. Never a to-do circle. */
export function TaskRow({ task, state, desk, score, selected = false, lifted = false, onOpen, onStart, onMenu, onKeyDown, preview = false, recent = false, onUndo }: RowProps) {
  const press = useLongPress(onMenu);
  const detail = detailOf(task);
  const done = state === 'done';
  const next = state === 'next' && !preview;
  const body = (
    <>
      <DrillTile drill={task.drill} size={34} />
      <span className={`min-w-0 ${desk ? '' : 'flex-1'}`}>
        <span className={`block text-body leading-tight ${desk ? 'truncate' : 'line-clamp-2'} ${done ? 'text-label2' : next ? 'font-semibold' : 'font-medium'}`}>{preview ? task.title : nameInGroup(task)}</span>
        {!desk && done && score ? (
          <span className="num mt-1 flex items-center gap-2 text-subhead text-label2">
            <ScoreBar value={score.fill} />
            {score.text}
          </span>
        ) : (
          detail && !(desk && done) && <span className={`num mt-0.5 block truncate text-subhead text-label2 ${desk ? 'leading-tight' : ''}`}>{detail}</span>
        )}
      </span>
      {/* Desktop's result column: the bar drops out below 1200px, where the text alone says it. */}
      {desk && (
        <span className="num flex min-w-0 items-center justify-end gap-2 text-subhead text-label2">
          {done && score && (
            <>
              <span className="hidden desk-m:contents">
                <ScoreBar value={score.fill} className="w-12" />
              </span>
              <span className="shrink-0 whitespace-nowrap text-label">{score.text}</span>
            </>
          )}
          {/* Room for the Undo button, which sits over it: a button can't nest in the row's button. */}
          {recent && <span aria-hidden className="w-9 shrink-0" />}
        </span>
      )}
      {done ? (
        <CheckCircle size={desk ? 24 : 26} weight="fill" className="shrink-0 justify-self-end text-ok" role="img" aria-label="Done today" />
      ) : (
        <span className={`flex shrink-0 items-center justify-end ${desk ? `gap-2.5 ${next ? 'pr-9.5' : ''}` : next ? '' : 'gap-1'}`}>
          <span className={`num ${desk ? 'text-subhead' : ''} ${next ? `font-semibold ${desk ? 'text-label' : ''}` : 'text-label2'}`}>{clock(task.seconds)}</span>
          {!next && !desk && <CaretRight size={16} weight="bold" className="text-label3-graphic" aria-hidden />}
        </span>
      )}
    </>
  );
  const mainButton = (
    <button
      type="button"
      data-task={task.id}
      aria-current={selected ? 'true' : undefined}
      onClick={() => {
        if (!press.fired.current) onOpen();
      }}
      onKeyDown={onKeyDown}
      {...press.handlers}
      className={`${desk ? 'col-span-4 col-start-1 row-start-1 grid grid-cols-subgrid gap-x-3' : 'flex flex-1 gap-3 py-2.5 pl-4'} min-w-0 items-center self-stretch text-left focus-visible:outline-none! select-none [-webkit-touch-callout:none]`}
    >
      {body}
    </button>
  );
  const play = next && (
    <button
      type="button"
      onClick={onStart}
      aria-label={`Start ${task.title}`}
      className={`press grid shrink-0 place-items-center rounded-full bg-tint text-on-tint ${desk ? 'col-start-4 row-start-1 size-7 justify-self-end' : 'ml-2 size-8'}`}
    >
      <Play size={desk ? 12 : 14} weight="fill" aria-hidden />
    </button>
  );
  if (desk) {
    // The row grid: tile | title | result | length | menu. Rows grow with the window
    // between 60 and 84px. Next has a 3px bar, selected the neutral wash; the focus ring goes round the row, clear of the time.
    return (
      <li
        data-row
        className={`group relative grid min-h-15 max-h-21 flex-[1_0_--spacing(15)] grid-cols-[--spacing(8.5)_minmax(0,1fr)_minmax(0,clamp(--spacing(30),12vw,--spacing(60)))_--spacing(18)_--spacing(9)] items-center gap-x-3 pr-2.5 pl-4 has-[[data-task]:focus-visible]:[box-shadow:inset_0_0_0_2px_var(--tint)] ${selected ? 'is-selected' : 'hover-fill'} ${preview ? 'dashed-tint rounded-xl' : ''}`}
      >
        {next && <span className="absolute inset-y-0 left-0 w-0.75 bg-tint" aria-hidden />}
        {mainButton}
        {play}
        {recent && (
          <KeyHint label="Undo" keys={['⌘', 'Z']} className="col-start-3 row-start-1 justify-self-end">
            <button type="button" aria-label="Undo" onClick={onUndo} className="hover-fill grid size-9 shrink-0 place-items-center rounded-full text-tint-text">
              <ArrowCounterClockwise size={18} weight="bold" aria-hidden />
            </button>
          </KeyHint>
        )}
        {preview ? (
          <span className="col-start-5 row-start-1" />
        ) : (
          <button
            type="button"
            aria-label={`More for ${task.title}`}
            aria-haspopup="menu"
            onClick={(e) => onMenu(e.currentTarget)}
            className={`hover-fill col-start-5 row-start-1 grid size-9 shrink-0 place-items-center rounded-full text-label2 ${selected ? '' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`}
          >
            <DotsThree size={22} weight="bold" aria-hidden />
          </button>
        )}
      </li>
    );
  }
  return (
    <li data-row className={`relative flex min-h-16 items-center pr-3 has-[[data-task]:focus-visible]:[box-shadow:inset_0_0_0_2px_var(--tint)] has-[>button[data-task]:active]:bg-(--desk-press) ${next ? 'row-next' : ''} ${preview ? 'dashed-tint rounded-xl' : ''} group`}>
      {mainButton}
      {play}
      {!lifted && <span aria-hidden className="absolute right-0 bottom-0 left-16.5 h-px bg-sep/70" />}
    </li>
  );
}

/** The split tasks' shared name, over the run of rows that came from one save. */
export const GroupCaption = ({ name, children }: { name: string; children?: ReactNode }) => (
  <li className="flex min-h-8 items-end justify-between px-4 pb-1 text-footnote font-semibold text-label2">
    <span className="truncate">{name}</span>
    {children}
  </li>
);

/** Struck-through name with Undo, in the gap the deletion left (not a toast); the bar drains over what is left of the real window. */
export function UndoRow({ undo, label, now = Date.now }: { undo: Undo; label: string; now?: () => number }) {
  const still = useReducedMotion();
  const [, step] = useState(0);
  // With motion reduced the bar can't drain, so it steps down once a second instead of sitting full.
  useEffect(() => {
    if (!still) return;
    const t = window.setInterval(() => step((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [still]);
  const left = Math.max(0, UNDO_MS - (now() - undo.at));
  // The drain is timed once per deletion: retiming it on every re-render would make it jump.
  const drain = useMemo(() => Math.max(0, UNDO_MS - (now() - undo.at)), [undo, now]);
  const bar = still ? left : drain;
  const { error, act } = useAct();
  useEffect(() => {
    // A failed dismiss keeps the row up with the reason, like a failed Undo tap. Timed from the deadline, not
    // `left`, so the re-render that shows the failure doesn't dismiss again.
    const t = window.setTimeout(() => void act(library.dismissUndo()), Math.max(0, undo.at + UNDO_MS - now()));
    return () => window.clearTimeout(t);
  }, [undo, now, act]);
  return (
    <li className="fade-in relative flex min-h-13 shrink-0 items-center gap-3 overflow-hidden pr-1.5 pl-4" role="status">
      <span className="min-w-0 flex-1 truncate text-subhead text-label2">
        {error ?? (
          <>
            <s className="decoration-label3">{label}</s>
            <span className="sr-only"> removed</span>
          </>
        )}
      </span>
      <button type="button" onClick={() => void act(library.undo())} className="press flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-subhead font-semibold text-tint-text">
        <ArrowCounterClockwise size={17} weight="bold" aria-hidden />
        Undo
      </button>
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.75 overflow-hidden bg-cell2">
        <span key={undo.at} className="drain block h-full bg-tint" style={{ ['--drain-ms' as string]: `${bar}ms`, ['--drain-left' as string]: bar / UNDO_MS } as CSSProperties} />
      </span>
    </li>
  );
}
