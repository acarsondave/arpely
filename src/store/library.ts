import { useSyncExternalStore } from 'react';
import { betterTake, gradesOf, unitWord, type RunGrades } from './reps';
import { StorageError, type Clip, type Db, type Op, type Reader } from './db';
import { beyondKept, freeable } from './clipNames';
import { freeTask } from './freeDrills';
import { appDb } from './prefs';
import { STARTER_CHORDS } from '../plan/curriculum';
import {
  dateKey,
  newId,
  TASK_LIMIT,
  type DayLog,
  type Meta,
  type Onboarding,
  type Routine,
  type RoutineVersion,
  type Task,
  type Undo,
  QUICK_MINUTES,
} from './model';
import { hasUnkept, movedPick } from './editTask';

/** How long a delete can be undone. The undo row drains over exactly this. */
export const UNDO_MS = 8000;
/** Edits closer together than this share one "before an edit" version, so typing doesn't flood history. */
const EDIT_WINDOW_MS = 10 * 60_000;
/** Oldest versions beyond this many are dropped as new ones are kept. */
const HISTORY_CAP = 50;

export class LimitError extends Error {
  constructor() {
    super(`A routine holds up to ${TASK_LIMIT} tasks`);
    this.name = 'LimitError';
  }
}

export type LibraryState = {
  status: 'loading' | 'ready' | 'failed';
  error: unknown;
  /** Oldest first. */
  routines: Routine[];
  active: string | null;
  days: ReadonlyMap<string, DayLog>;
  /** Newest first. */
  history: RoutineVersion[];
  undo: Undo | null;
  onboarding: Onboarding | null;
  quick: Record<string, string[]>;
  quickMinutes: number;
  footageTakes: number;
  /** Null until onboarding or the routine manager sets it; see knownChordsOf. */
  knownChords: string[] | null;
  jotterOffered: string | null;
  /** Null until the film offer is answered. */
  film: 'on' | 'off' | null;
  /** Null until a note-finder run has moved it. */
  finder: { at: number; pips: number } | null;
  /** Null until a Play it back run has moved it. */
  playback: { at: number; pips: number } | null;
  /** Null until an ear quiz round has moved it; read per kind with chordQuiz asQuizStanding. */
  quiz: Record<string, unknown> | null;
};

const EMPTY: LibraryState = {
  status: 'loading',
  error: null,
  routines: [],
  active: null,
  days: new Map(),
  history: [],
  undo: null,
  onboarding: null,
  quick: {},
  quickMinutes: QUICK_MINUTES,
  footageTakes: 0,
  knownChords: null,
  jotterOffered: null,
  film: null,
  finder: null,
  playback: null,
  quiz: null,
};

/** Every store the library reads or writes: a change plans from all of them. Clips stay out of the snapshot
 * (they hold video) but are read and written in the same transaction, so a clip and Footage's count agree. */
const STORES = ['routines', 'days', 'history', 'meta', 'clips'] as const satisfies Parameters<Db['update']>[0];
type Planned<T> = { ops: Op[]; next: LibraryState; result?: T };

const meta = <K extends keyof Meta>(key: K, value: Meta[K] | undefined): Op => ({ store: 'meta', key, value });

/**
 * Routines, the daily log and history, held in memory and written through to IndexedDB.
 * Every change reads what is stored, computes the next state and writes all of its records in one
 * transaction, and only then shows it: a failed write leaves both the screen and the disk as they
 * were. Planning from the stored records, not the copy in memory, is what keeps two tabs from
 * writing over each other (docs/DECISIONS.md, "Data and accounts"); a ping on `channel` tells
 * the other tabs to read again so their screens catch up.
 */
export class Library {
  private state: LibraryState = EMPTY;
  private readonly listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private loading: Promise<void> | null = null;
  /** Another tab wrote while a read was in flight: that read may predate it, so read once more. */
  private readAgain = false;
  /** Bumped by every committed change, so a read that started before one knows its snapshot is older. */
  private commits = 0;
  private readonly open: () => Promise<Db>;
  private readonly now: () => number;
  private readonly channel: BroadcastChannel | null;

  constructor(open: () => Promise<Db>, now: () => number = Date.now, channel: BroadcastChannel | null = null) {
    this.open = open;
    this.now = now;
    this.channel = channel;
    channel?.addEventListener('message', () => {
      // A library this tab never read has nothing to catch up on.
      if (this.state.status === 'loading' && !this.loading) return;
      this.readAgain = true;
      void this.load();
    });
  }

  get = () => this.state;

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  private set(next: LibraryState) {
    this.state = next;
    this.listeners.forEach((l) => l());
  }

  /** Reads everything. A failure is kept in state (the screen shows it with Retry), not thrown. */
  load(): Promise<void> {
    this.loading ??= (async () => {
      do {
        this.readAgain = false;
        await this.read();
      } while (this.readAgain);
    })().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async read() {
    if (this.state.status === 'failed') this.set({ ...this.state, status: 'loading', error: null });
    const commits = this.commits;
    try {
      const db = await this.open();
      const next = await db.view([...STORES], snapshot);
      // A change committed while this read ran and showed a newer state; this snapshot would undo it.
      if (this.commits === commits) this.set(next);
    } catch (error) {
      this.set({ ...EMPTY, status: 'failed', error });
    }
  }

  /** Runs one change after the ones before it. `plan` returns the writes and new state; it may also read clips. */
  private change<T = void>(plan: (s: LibraryState, r: Reader) => Planned<T> | Promise<Planned<T>>): Promise<T> {
    const run = this.queue.then(async () => {
      // Wait for the first read, and refuse when it failed: the screen already says why, with Retry.
      if (this.state.status === 'loading') await this.load();
      if (this.state.status !== 'ready') throw this.state.error instanceof StorageError ? this.state.error : new StorageError('failed', this.state.error);
      const db = await this.open();
      const { next, result } = await db.update([...STORES], async (r) => {
        const planned = await plan(await snapshot(r), r);
        return { ops: planned.ops, result: planned };
      });
      this.commits++;
      this.set(next);
      this.channel?.postMessage('changed');
      return result as T;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  private routine(s: LibraryState, id: string): Routine {
    const r = s.routines.find((x) => x.id === id);
    if (!r) throw new Error('its routine was deleted');
    return r;
  }

  /** The version kept before an edit: at most one per routine per EDIT_WINDOW_MS, unless that one lacks a task with a mark. */
  private keepBeforeEdit(s: LibraryState, before: Routine): { ops: Op[]; history: RoutineVersion[] } {
    const now = this.now();
    const recent = s.history.find((v) => v.routineId === before.id && v.reason === 'edit' && now - v.at < EDIT_WINDOW_MS);
    if (recent && !hasUnkept(before, recent.routine, s.days)) return { ops: [], history: s.history };
    return this.keep(s.history, { id: newId(), routineId: before.id, reason: 'edit', at: now, routine: before });
  }

  private keep(history: RoutineVersion[], v: RoutineVersion): { ops: Op[]; history: RoutineVersion[] } {
    const all = [v, ...history];
    const dropped = all.slice(HISTORY_CAP);
    return {
      ops: [{ store: 'history', key: v.id, value: v }, ...dropped.map((d): Op => ({ store: 'history', key: d.id }))],
      history: all.slice(0, HISTORY_CAP),
    };
  }

  /** Replaces one routine's record (keeping a version first) and swaps it into state. */
  private edit(s: LibraryState, id: string, change: (r: Routine) => Routine, extra: Op[] = [], patch: Partial<LibraryState> = {}) {
    const before = this.routine(s, id);
    const after = { ...change(before), updatedAt: this.now() };
    const kept = this.keepBeforeEdit(s, before);
    return {
      ops: [{ store: 'routines', key: id, value: after } as Op, ...kept.ops, ...extra],
      next: { ...s, ...patch, routines: s.routines.map((r) => (r.id === id ? after : r)), history: kept.history },
    };
  }

  /* -------------------------------------------------------------- routines */

  /** `known` seeds the user's chord vocabulary (onboarding's chord question), in the same write. */
  createRoutine(input: { name: string; chords?: string[]; tasks?: Task[]; known?: string[] }, finishOnboarding = false): Promise<string> {
    return this.change((s) => {
      if ((input.tasks?.length ?? 0) > TASK_LIMIT) throw new LimitError();
      const now = this.now();
      const r: Routine = { id: newId(), name: input.name.trim(), chords: input.chords ?? [], tasks: input.tasks ?? [], createdAt: now, updatedAt: now };
      const ops: Op[] = [{ store: 'routines', key: r.id, value: r }, meta('active', r.id)];
      let onboarding = s.onboarding;
      if (finishOnboarding && onboarding) {
        onboarding = { ...onboarding, status: 'completed' };
        ops.push(meta('onboarding', onboarding));
      }
      const knownChords = input.known ?? s.knownChords;
      if (input.known) ops.push(meta('knownChords', input.known));
      return { ops, next: { ...s, routines: [...s.routines, r], active: r.id, onboarding, knownChords }, result: r.id };
    });
  }

  setActive(id: string) {
    return this.change((s) => {
      this.routine(s, id);
      return { ops: [meta('active', id)], next: { ...s, active: id } };
    });
  }

  renameRoutine(id: string, name: string) {
    return this.change((s) => this.edit(s, id, (r) => ({ ...r, name: name.trim() })));
  }

  /** A function reads the store inside the write, so a claim can't race a routine edit or another tab. */
  setKnownChords(to: string[] | ((s: LibraryState) => string[])) {
    return this.change((s) => {
      const knownChords = typeof to === 'function' ? to(s) : to;
      return { ops: [meta('knownChords', knownChords)], next: { ...s, knownChords } };
    });
  }

  /** Deletes a routine, keeping it in history and in the undo record, all in one write. */
  deleteRoutine(id: string) {
    return this.change((s) => {
      if (s.routines.length <= 1) throw new Error('Cannot delete the only routine');
      const routine = this.routine(s, id);
      const at = this.now();
      const versionId = newId();
      const kept = this.keep(s.history, { id: versionId, routineId: id, reason: 'delete', at, routine });
      const wasActive = s.active === id;
      const routines = s.routines.filter((r) => r.id !== id);
      const active = wasActive ? (routines[0]?.id ?? null) : s.active;
      const undo: Undo = { kind: 'routine', at, routine, versionId, wasActive };
      return {
        ops: [{ store: 'routines', key: id }, ...kept.ops, meta('undo', undo), meta('active', active ?? undefined)],
        next: { ...s, routines, active, history: kept.history, undo },
      };
    });
  }

  /**
   * Adds a kept version back as a new routine, never over the one it came from:
   * the active routine stays (the caller offers "Use now"). Returns the new routine's id.
   */
  restoreVersion(versionId: string): Promise<string> {
    return this.change((s) => {
      const v = s.history.find((x) => x.id === versionId);
      if (!v) throw new Error(`No version ${versionId}`);
      const now = this.now();
      const r: Routine = { ...v.routine, id: newId(), tasks: v.routine.tasks.map((t) => ({ ...t, id: newId() })), createdAt: now, updatedAt: now };
      return { ops: [{ store: 'routines', key: r.id, value: r }], next: { ...s, routines: [...s.routines, r] }, result: r.id };
    });
  }

  /** Takes a restored routine back out (the Undo on "Restored"). Nothing was overwritten, so nothing is kept. */
  unrestore(id: string) {
    return this.change((s) => {
      const routines = s.routines.filter((r) => r.id !== id);
      const active = s.active === id ? (routines[0]?.id ?? null) : s.active;
      return { ops: [{ store: 'routines', key: id }, meta('active', active ?? undefined)], next: { ...s, routines, active } };
    });
  }

  /* -------------------------------------------------------------- tasks */

  addTasks(routineId: string, tasks: Task[], at?: number) {
    return this.change((s) => {
      const r = this.routine(s, routineId);
      if (r.tasks.length + tasks.length > TASK_LIMIT) throw new LimitError();
      return this.edit(s, routineId, (x) => {
        const list = [...x.tasks];
        list.splice(at ?? list.length, 0, ...tasks);
        return { ...x, tasks: list };
      });
    });
  }

  /** Fills an empty routine from a template; it takes the template's chords only when it has none, so its module follows. */
  fillFromTemplate(routineId: string, tasks: Task[], chords: string[]) {
    return this.change((s) => {
      if (this.routine(s, routineId).tasks.length > 0) throw new Error('A template only fills an empty routine');
      if (tasks.length > TASK_LIMIT) throw new LimitError();
      return this.edit(s, routineId, (x) => ({ ...x, tasks, chords: x.chords.length ? x.chords : chords }));
    });
  }

  /** Replaces one task with what the editor saved: one task, or several when the edit added pairs or blocks. */
  replaceTask(routineId: string, taskId: string, tasks: Task[]) {
    return this.change((s) => {
      const r = this.routine(s, routineId);
      if (!r.tasks.some((t) => t.id === taskId)) throw new Error('it was deleted');
      if (r.tasks.length - 1 + tasks.length > TASK_LIMIT) throw new LimitError();
      const pick = s.quick[routineId];
      const quick = pick ? { ...s.quick, [routineId]: movedPick(pick, taskId, tasks) } : s.quick;
      return this.edit(s, routineId, (x) => ({ ...x, tasks: x.tasks.flatMap((t) => (t.id === taskId ? tasks : [t])) }), pick ? [meta('quick', quick)] : [], { quick });
    });
  }

  moveTask(routineId: string, taskId: string, by: -1 | 1) {
    return this.change((s) =>
      this.edit(s, routineId, (x) => {
        const i = x.tasks.findIndex((t) => t.id === taskId);
        const j = i + by;
        if (i < 0 || j < 0 || j >= x.tasks.length) return x;
        const list = [...x.tasks];
        list.splice(j, 0, ...list.splice(i, 1));
        return { ...x, tasks: list };
      }),
    );
  }

  /** Deletes a task and writes the undo record with it. */
  deleteTask(routineId: string, taskId: string) {
    return this.change((s) => {
      const r = this.routine(s, routineId);
      const index = r.tasks.findIndex((t) => t.id === taskId);
      const task = r.tasks[index];
      if (!task) throw new Error(`No task ${taskId}`);
      const undo: Undo = { kind: 'task', at: this.now(), routineId, index, task };
      return this.edit(s, routineId, (x) => ({ ...x, tasks: x.tasks.filter((t) => t.id !== taskId) }), [meta('undo', undo)], { undo });
    });
  }

  /** Puts back what the last delete took, if its window hasn't passed. */
  undo() {
    return this.change((s) => {
      const u = s.undo;
      if (!u || this.now() - u.at > UNDO_MS) return { ops: [meta('undo', undefined)], next: { ...s, undo: null } };
      if (u.kind === 'task') {
        const r = s.routines.find((x) => x.id === u.routineId);
        if (!r) return { ops: [meta('undo', undefined)], next: { ...s, undo: null } };
        const tasks = [...r.tasks];
        tasks.splice(Math.min(u.index, tasks.length), 0, u.task);
        const back = { ...r, tasks, updatedAt: this.now() };
        return {
          ops: [{ store: 'routines', key: r.id, value: back }, meta('undo', undefined)],
          next: { ...s, routines: s.routines.map((x) => (x.id === r.id ? back : x)), undo: null },
        };
      }
      const routines = [...s.routines, u.routine].sort((a, b) => a.createdAt - b.createdAt);
      const active = u.wasActive ? u.routine.id : s.active;
      return {
        ops: [{ store: 'routines', key: u.routine.id, value: u.routine }, { store: 'history', key: u.versionId }, meta('undo', undefined), meta('active', active ?? undefined)],
        next: { ...s, routines, active, history: s.history.filter((v) => v.id !== u.versionId), undo: null },
      };
    });
  }

  dismissUndo() {
    return this.change((s) => ({ ops: [meta('undo', undefined)], next: { ...s, undo: null } }));
  }

  /* -------------------------------------------------------------- the day */

  private day(s: LibraryState, date: string): DayLog {
    return s.days.get(date) ?? { date, marks: {} };
  }

  private putDay(s: LibraryState, d: DayLog) {
    const empty = Object.keys(d.marks).length === 0 && !d.note;
    const days = new Map(s.days);
    if (empty) days.delete(d.date);
    else days.set(d.date, d);
    return { ops: [{ store: 'days', key: d.date, value: empty ? undefined : d } as Op], next: { ...s, days } };
  }

  /**
   * Marks tasks done today; `hand` for "I did this". `score` is what a drill that listened counted, kept on
   * the mark with its fill against the best so far in the same unit (a new best fills the bar). `seconds` is
   * the time played, for a drill outside the routine; a task's mark carries the task's length.
   */
  markDone(taskIds: string[], { at, score, seconds, hand = false }: { at?: Date; seconds?: number; score?: { value: number; unit: string } & RunGrades; hand?: boolean } = {}) {
    const now = at ?? new Date(this.now());
    return this.change((s) => {
      const d = this.day(s, dateKey(now));
      const marks = { ...d.marks };
      const length = new Map(s.routines.flatMap((r) => r.tasks.map((t) => [t.id, t.seconds] as const)));
      for (const id of taskIds) {
        // A second run today keeps the day's better score in the same unit, so a best never goes down.
        const had = d.marks[id]?.score;
        const kept = score ? betterTake(had, scoreMark(s, id, score)) : had;
        // A tick never turns a task already played through today into a hand tick.
        const byHand = hand && (!d.marks[id] || d.marks[id].hand === true);
        marks[id] = { at: now.getTime(), seconds: seconds ?? length.get(id) ?? 0, ...(kept && { score: kept }), ...(byHand && { hand: true as const }) };
      }
      return this.putDay(s, { ...d, marks });
    });
  }

  /** "Clear today's record". */
  clearMark(taskId: string, now = new Date(this.now())) {
    return this.change((s) => {
      const d = this.day(s, dateKey(now));
      const marks = Object.fromEntries(Object.entries(d.marks).filter(([id]) => id !== taskId));
      return this.putDay(s, { ...d, marks });
    });
  }

  setNote(note: string, now = new Date(this.now())) {
    return this.change((s) => {
      const d = this.day(s, dateKey(now));
      const trimmed = note.trim();
      const next: DayLog = { date: d.date, marks: d.marks, ...(trimmed ? { note: trimmed } : {}) };
      return this.putDay(s, next);
    });
  }

  /* -------------------------------------------------------------- memory */

  rememberQuick(routineId: string, ids: string[]) {
    return this.change((s) => {
      const quick = { ...s.quick, [routineId]: ids };
      return { ops: [meta('quick', quick)], next: { ...s, quick } };
    });
  }

  rememberQuickMinutes(minutes: number) {
    return this.change((s) => ({ ops: [meta('quickMinutes', minutes)], next: { ...s, quickMinutes: minutes } }));
  }

  /** The end-of-day jotter opened by itself today. */
  offerJotter(now = new Date(this.now())) {
    const date = dateKey(now);
    return this.change((s) => ({ ops: [meta('jotterOffered', date)], next: { ...s, jotterOffered: date } }));
  }

  setFilm(film: 'on' | 'off') {
    return this.change((s) => ({ ops: [meta('film', film)], next: { ...s, film } }));
  }

  /**
   * Keeps a filmed clip on the device, then drops unpinned clips from all but the newest KEEP_SITTINGS sittings
   * (a sitting is one check's takes) and past CAP_BYTES, so footage can't fill the disk. `s` was read in this
   * write, so its count already matches the clips store.
   */
  keepClip(clip: Clip) {
    return this.change(async (s, r) => {
      const all = (await r.getAll('clips')).filter((c) => c.id !== clip.id);
      const drop = beyondKept([...all, clip], clip.check);
      const footageTakes = all.length + 1 - drop.length;
      return {
        ops: [{ store: 'clips', key: clip.id, value: clip }, ...drop.map((id) => ({ store: 'clips' as const, key: id }))],
        next: { ...s, footageTakes },
      };
    });
  }

  /** Settings' Delete all videos: every clip, pinned ones too, in one write. */
  removeAllClips() {
    return this.change(async (s, r) => {
      // IndexedDB hands back Blob handles, not their bytes, so reading every clip here is cheap.
      const all = await r.getAll('clips');
      return { ops: all.map((c) => ({ store: 'clips' as const, key: c.id })), next: { ...s, footageTakes: 0 } };
    });
  }

  /** Settings' Free: lets the oldest unpinned sittings go (freeable), read inside the write. Resolves what went. */
  freeClips() {
    return this.change<{ count: number; bytes: number }>(async (s, r) => {
      const all = await r.getAll('clips');
      const drop = freeable(all);
      return {
        ops: drop.map((c) => ({ store: 'clips' as const, key: c.id })),
        next: { ...s, footageTakes: all.length - drop.length },
        result: { count: drop.length, bytes: drop.reduce((n, c) => n + c.video.size, 0) },
      };
    });
  }

  /** Every kept clip, video included. Footage reads them when it opens; they never sit in state. */
  async clips(): Promise<Clip[]> {
    return (await this.open()).getAll('clips');
  }

  /** Reads the clip inside the write, so pinning one deleted meanwhile (another tab) can't bring it back. */
  pinClip(id: string, kept: boolean) {
    return this.change(async (s, r) => {
      const clip = await r.get('clips', id);
      return { ops: clip ? [{ store: 'clips', key: id, value: { ...clip, kept } }] : [], next: s };
    });
  }

  /** Deleting a clip lowers the Footage count with it: Today's tile never reads more than Footage shows. */
  removeClip(id: string) {
    return this.change(async (s, r) => {
      const footageTakes = s.footageTakes - ((await r.get('clips', id)) ? 1 : 0);
      return { ops: [{ store: 'clips', key: id }], next: { ...s, footageTakes } };
    });
  }

  setFinder(finder: { at: number; pips: number }) {
    return this.change((s) => ({ ops: [meta('finder', finder)], next: { ...s, finder } }));
  }

  setPlayback(playback: { at: number; pips: number }) {
    return this.change((s) => ({ ops: [meta('playback', playback)], next: { ...s, playback } }));
  }

  /** One ear-quiz kind's standing; the other kind's is kept as it is. */
  setQuiz(kind: 'chordtype' | 'nextchord', standing: { at: number; pips: number; missed: string[] }) {
    return this.change((s) => {
      const quiz = { ...s.quiz, [kind]: standing };
      return { ops: [meta('quiz', quiz)], next: { ...s, quiz } };
    });
  }

  setOnboarding(onboarding: Onboarding) {
    return this.change((s) => ({ ops: [meta('onboarding', onboarding)], next: { ...s, onboarding } }));
  }
}

/** The library as stored, read through one transaction. */
async function snapshot(r: Reader): Promise<LibraryState> {
  const [routines, days, history, active, undo, onboarding, quick, quickMinutes, takes, known, jotter, film, finder, playback, quiz] = await Promise.all([
    r.getAll('routines'),
    r.getAll('days'),
    r.getAll('history'),
    r.get('meta', 'active'),
    r.get('meta', 'undo'),
    r.get('meta', 'onboarding'),
    r.get('meta', 'quick'),
    r.get('meta', 'quickMinutes'),
    // Counted from the clips themselves: a stored number could drift from them and never correct.
    r.count('clips'),
    r.get('meta', 'knownChords'),
    r.get('meta', 'jotterOffered'),
    r.get('meta', 'film'),
    r.get('meta', 'finder'),
    r.get('meta', 'playback'),
    r.get('meta', 'quiz'),
  ]);
  routines.sort((a, b) => a.createdAt - b.createdAt);
  history.sort((a, b) => b.at - a.at);
  return {
    status: 'ready',
    error: null,
    routines,
    active: typeof active === 'string' && routines.some((x) => x.id === active) ? active : (routines[0]?.id ?? null),
    days: new Map(days.map((d) => [d.date, d])),
    history,
    undo: (undo as Undo | undefined) ?? null,
    onboarding: (onboarding as Onboarding | undefined) ?? null,
    quick: (quick as Record<string, string[]> | undefined) ?? {},
    quickMinutes: typeof quickMinutes === 'number' ? quickMinutes : QUICK_MINUTES,
    footageTakes: takes,
    knownChords: Array.isArray(known) && known.every((c) => typeof c === 'string') ? known : null,
    jotterOffered: typeof jotter === 'string' ? jotter : null,
    film: film === 'on' || film === 'off' ? film : null,
    // The shape is checked here; the rung's range is checked where it is used (finderQuiz asLadder), which knows the ladder's length.
    finder: isStanding(finder) ? finder : null,
    playback: isStanding(playback) ? playback : null,
    quiz: quiz && typeof quiz === 'object' && !Array.isArray(quiz) ? (quiz as Record<string, unknown>) : null,
  };
}

const isStanding = (v: unknown): v is { at: number; pips: number } =>
  typeof v === 'object' && v !== null && Number.isInteger((v as { at?: unknown }).at) && Number.isInteger((v as { pips?: unknown }).pips);

/** The user's chord vocabulary: the saved list, else what onboarding's chord question gathered. */
export const knownChordsOf = (s: Pick<LibraryState, 'knownChords' | 'onboarding'>) =>
  s.knownChords ?? (s.onboarding ? [...new Set([...s.onboarding.chords, ...s.onboarding.heard])] : []);

/** The chords a drill can be built from: the user's own, else the routine's, else the starter set. */
export const drillChordsOf = (s: Pick<LibraryState, 'knownChords' | 'onboarding'>, routine: Pick<Routine, 'chords'>) => {
  const known = knownChordsOf(s);
  return known.length >= 2 ? known : routine.chords.length >= 2 ? routine.chords : [...STARTER_CHORDS];
};

export const library = new Library(appDb, Date.now, typeof BroadcastChannel === 'function' ? new BroadcastChannel('arpely.library') : null);

export function useLibrary(): LibraryState {
  return useSyncExternalStore(library.subscribe, library.get);
}

/** The ids of tasks ticked on a given day; a free drill ticks none. */
export const doneOn = (s: LibraryState, date: string): ReadonlySet<string> => new Set(Object.keys(s.days.get(date)?.marks ?? {}).filter((id) => !freeTask(id)));

/** Days with a tick or a free drill: what the streak counts. */
export const practisedDays = (s: LibraryState): ReadonlySet<string> =>
  new Set([...s.days.values()].filter((d) => Object.keys(d.marks).length > 0).map((d) => d.date));

export const activeRoutine = (s: LibraryState): Routine | null => s.routines.find((r) => r.id === s.active) ?? null;

/** A task's scores in `unit`, one per day, oldest first. */
export function scoreDays(s: LibraryState, id: string, unit: string): { date: string; value: number }[] {
  return [...s.days.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((d) => {
      const sc = d.marks[id]?.score;
      return sc?.value !== undefined && sc.unit === unit ? [{ date: d.date, value: sc.value }] : [];
    });
}

/** What the drill compares a run against: the task's last score in `unit` and its best. */
export function scoreHistory(s: LibraryState, id: string, unit: string): { last?: number; best?: number } {
  const values = scoreDays(s, id, unit).map((d) => d.value);
  return values.length ? { last: values.at(-1), best: Math.max(...values) } : {};
}

/** A drill's count as a mark's score: `26/min`, `41 clean`, and the bar's fill against the best before it. */
function scoreMark(s: LibraryState, id: string, { value, unit, ...grades }: { value: number; unit: string } & RunGrades) {
  const best = Math.max(value, scoreHistory(s, id, unit).best ?? 0);
  const word = unitWord(unit, grades.reps);
  const text = unit.startsWith('/') || unit === '%' ? `${value}${unit}` : `${value} ${word}`;
  return { text, fill: best ? value / best : 0, value, unit, ...gradesOf(grades) };
}
