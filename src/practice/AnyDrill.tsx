import { useEffect, useState } from 'react';
import { CaretRight } from '../ui/icons';
import { navigate, ROUTES, useSearch } from '../app/router';
import { clearRun } from '../plan/run';
import { setSessionPlan } from '../plan/session';
import { freeTaskId } from '../store/freeDrills';
import { getPref, setPref } from '../store/prefs';
import { drillChordsOf, library, useLibrary } from '../store/library';
import { CHORD_DRILLS, DRILLS, type DrillKind, type Task } from '../store/model';
import { withChords } from '../store/editTask';
import { DrillTile } from '../ui/parts';
import { asEarConfig, EAR_START, type EarConfig } from '../drills/earQuiz';
import { asScaleConfig, SCALE_START, type ScaleConfig } from '../drills/scales';
import { SPIDER_START } from '../drills/spider';
import { keepSpiderPref, useSpiderPref } from './spiderSetup';
import { asLadder } from '../drills/finderQuiz';
import { CloseButton, Page, Top } from './frame';
import { DrillSetup, hasSetup, type SetupDone } from './setups';

/** Free drills run for a minute, the trainer, reinforce, scales and spider two. */
const SECONDS: Partial<Record<DrillKind, number>> = { trainer: 120, reinforce: 120, scales: 120, spider: 120 };

const PICKABLE = DRILLS.filter((d) => hasSetup(d.kind));

// Replace, so Back from Today doesn't reopen a setup that's done with.
const home = () => navigate(ROUTES.today.path, { replace: true });

/** `?edit=<routine>/<task>` from a task's Edit chords; read once, when the page opens. */
function editTarget(): { routineId: string; taskId: string } | null {
  const [routineId, taskId] = (new URLSearchParams(location.search).get('edit') ?? '').split('/');
  return routineId && taskId ? { routineId, taskId } : null;
}

/**
 * Any drill: practise one drill outside the routine. Pick the drill, set it up, play it as a single
 * task. It keeps the day's streak and minutes, ticks nothing in the routine and keeps no score (`free`
 * on the plan), since it belongs to no task. The same setup edits a task's chords (Edit chords): Save writes them back and returns to
 * Today without starting anything. The Practice screen with no session opens these setups too.
 */
export function AnyDrill() {
  const lib = useLibrary();
  const [edit] = useState(editTarget);
  // The picked drill lives in the URL (?d=changes), so Back and Esc from its setup return to the picker
  // the way the close button does, rather than leaving Any drill.
  const search = useSearch();
  const asked = new URLSearchParams(search).get('d');
  const drill = PICKABLE.find((d) => d.kind === asked)?.kind ?? null;
  // The setup's history entry remembers how it was reached and what was last started from it. History
  // state outlives this component: a drill session unmounts it, and Back from the session remounts it.
  const entry = (history.state ?? {}) as { fromPicker?: boolean; last?: Task };
  // Opened from the picker, close steps back to it, so the setup's history entry doesn't linger as a
  // second picker under Back. Landed on directly (a reload, a link), there's no picker entry to return to.
  const pick = (kind: DrillKind) => navigate(`${ROUTES.drills.path}?d=${kind}`, { state: { fromPicker: true } });
  const toPicker = () => {
    if (entry.fromPicker) history.back();
    else navigate(ROUTES.drills.path, { replace: true });
  };
  const [ear, setEar] = useState<EarConfig | null>(null);
  const [scales, setScales] = useState<ScaleConfig | null>(null);
  const spider = useSpiderPref();
  const [saveError, setSaveError] = useState(false);
  const lib0 = lib.status === 'loading';
  const routine = edit && !lib0 ? lib.routines.find((r) => r.id === edit.routineId) : undefined;
  const task = routine?.tasks.find((t) => t.id === edit?.taskId);
  const stale = !!edit && !lib0 && (!task || !CHORD_DRILLS.includes(task.drill));
  // A task deleted (or never there) has no chords to edit: back to Today rather than a blank page.
  useEffect(() => {
    if (stale) home();
  }, [stale]);
  useEffect(() => {
    void library.load();
    // An unreadable preference opens on the starting set, which is what a fresh install has.
    getPref('earConfig').then(
      (v) => setEar(v === undefined ? EAR_START : asEarConfig(v)),
      (err: unknown) => {
        console.warn('The last interval ear setup could not be read; opening on the start.', err);
        setEar(EAR_START);
      },
    );
    getPref('scalesConfig').then(
      (v) => setScales(asScaleConfig(v)),
      (err: unknown) => {
        console.warn('The last scales setup could not be read; opening on the start.', err);
        setScales(SCALE_START);
      },
    );
  }, []);

  if (edit) {
    if (!routine || !task || stale) return null;
    const save = ({ task: t }: SetupDone) => {
      setSaveError(false);
      library.replaceTask(routine.id, task.id, [withChords(task, t.chords ?? [])]).then(home, (err: unknown) => {
        console.error('Edit chords could not save the task.', err);
        setSaveError(true);
      });
    };
    // The task's own chords stay pickable even when they're outside the known set the pool comes from.
    const pool = [...new Set([...(task.chords ?? []), ...drillChordsOf(lib, routine)])];
    return <DrillSetup task={task} pool={pool} ear={ear ?? EAR_START} scales={scales ?? SCALE_START} spider={spider ?? SPIDER_START} ladder={asLadder(lib.finder)} save failed={saveError ? 'Chords not saved. Try again.' : undefined} onStart={save} onClose={home} />;
  }

  // The ear setup opens on the last one kept, so it waits for that read.
  if ((drill === 'ear' && !ear) || (drill === 'scales' && !scales) || (drill === 'spider' && !spider)) return null;
  if (drill) {
    const active = lib.routines.find((r) => r.id === lib.active) ?? { chords: [] };
    const label = DRILLS.find((d) => d.kind === drill)?.label ?? 'Drill';
    // Back from a session reopens the setup on what was started, not on the defaults. History state is
    // only ever ours, but a malformed entry falls back to the defaults rather than into the setup.
    const last = entry.last;
    const kept = last && last.drill === drill && typeof last.id === 'string' && (last.chords === undefined || Array.isArray(last.chords));
    const free: Task = last && kept ? last : { id: freeTaskId(drill), title: label, drill, seconds: SECONDS[drill] ?? 60, note: '' };
    const start = ({ task: t, ear: e, scales: sc, spider: sp }: SetupDone) => {
      if (e) setPref('earConfig', e).catch((err: unknown) => console.warn('The interval ear setup could not be kept for next time.', err));
      if (sc) setPref('scalesConfig', sc).catch((err: unknown) => console.warn('The scales setup could not be kept for next time.', err));
      if (sp) void keepSpiderPref(sp);
      history.replaceState({ ...entry, last: t }, '');
      clearRun();
      setSessionPlan({ mode: 'task', routineId: '', routineName: 'Any drill', tasks: [t], free: true, ...(e && { ear: e }), ...(sc && { scales: sc }), ...(sp && { spider: sp }), createdAt: Date.now() });
      navigate(ROUTES.practice.path);
    };
    return <DrillSetup task={free} pool={drillChordsOf(lib, active)} ear={ear ?? EAR_START} scales={scales ?? SCALE_START} spider={spider ?? SPIDER_START} ladder={asLadder(lib.finder)} onStart={start} onClose={toPicker} />;
  }

  return (
    <Page>
      <Top title="Any drill" extra={<CloseButton onClick={home} />} />
      {/* The card clips and the list inside it scrolls, so the edge fade masks rows, never the card's own edge. */}
      <div className="mt-4 flex min-h-0 w-full max-w-(--setup-form-w) flex-col overflow-hidden rounded-card bg-cell card-edge">
        <ul className="thin-scroll fade-more flex min-h-0 scroll-pb-12 flex-col overflow-y-auto overscroll-contain" aria-label="Drills">
          {PICKABLE.map((d) => (
            <li key={d.kind} className="border-b border-sep first:rounded-t-card last:rounded-b-card last:border-b-0">
              <button type="button" onClick={() => pick(d.kind)} className="hover-fill press flex min-h-14 w-full items-center gap-3.5 px-4 py-2.5 rounded-[inherit] text-left focus-visible:-outline-offset-2!">
                <DrillTile drill={d.kind} size={30} />
                <span className="min-w-0 flex-1 truncate text-body font-semibold">{d.label}</span>
                <CaretRight size={18} weight="bold" className="text-label3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Page>
  );
}
