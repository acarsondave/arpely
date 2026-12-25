import { describe, expect, it } from 'vitest';
import type { Op } from '../store/db';
import type { DayLog, Routine, RoutineVersion } from '../store/model';
import { fromLegacy } from './legacy';
import { archive, doc } from './legacy.fixture';
import { catchUp } from './legacyCatchUp';

describe('catchUp', () => {
  const r1 = doc.routines[0] as (typeof doc.routines)[number];
  // The old site after the first move: a tick added to a day already brought across, a new day, and a task
  // the routine gained there.
  const later = {
    ...doc,
    updatedAt: 1_791_000_000_000,
    routines: [{ ...r1, tasks: [...r1.tasks, { id: 'new', title: 'Barre F', duration: '2' }] }],
    dailyLogs: {
      ...doc.dailyLogs,
      '2026-07-02': { ...doc.dailyLogs['2026-07-02'], completedTaskIds: [...doc.dailyLogs['2026-07-02'].completedTaskIds, 'song'] },
      '2026-07-04': { date: '2026-07-04', completedTaskIds: ['spider', 'new'], feedback: 'F rings now' },
    },
  };
  const first = fromLegacy(doc, archive).file;
  const { file } = fromLegacy(later, archive);
  /** The account as Arpely has it since the move: the routine renamed, a day's mark replaced by a played one, a tick undone. */
  const moved = () => {
    const days = structuredClone(first.stores.days ?? {}) as Record<string, DayLog>;
    const d2 = days['2026-07-02'] as DayLog;
    d2.marks.spider = { at: 1_782_100_000_000, seconds: 300 };
    delete d2.marks.perfect;
    return { routines: { r1: { ...(first.stores.routines?.r1 as Routine), name: 'Mine' } }, history: { ...first.stores.history }, days };
  };
  const cursor = { at: 1_790_000_000_000, day: '2026-07-02', ids: Object.keys((first.stores.days?.['2026-07-02'] as DayLog).marks) };
  const apply = (here: ReturnType<typeof moved>, ops: Op[]) => {
    for (const op of ops) (here[op.store as keyof typeof here] as Record<string, unknown>)[op.key] = op.value;
    return here;
  };

  it('adds only what was practised since, and keeps every Arpely edit', () => {
    const here = moved();
    const out = catchUp(file, here, cursor, later.updatedAt);
    expect(out.marks).toBe(3);
    const days = Object.fromEntries(out.ops.filter((o) => o.store === 'days').map((o) => [o.key, o.value as DayLog]));
    expect(Object.keys(days).sort()).toEqual(['2026-07-02', '2026-07-04']);
    expect(Object.keys(days['2026-07-02']?.marks ?? {}).sort()).toEqual(['p:G>C', 'six:1', 'six:2', 'song', 'spider']);
    expect(days['2026-07-02']?.marks.spider).toEqual({ at: 1_782_100_000_000, seconds: 300 });
    expect(days['2026-07-04']).toMatchObject({ note: 'F rings now', marks: { spider: {}, new: {} } });
    expect(out.ops.some((o) => o.store === 'routines')).toBe(false);
    // The tick on a task Arpely never had brings the old site's routine along as a version, so the day can name it.
    const versions = out.ops.filter((o) => o.store === 'history').map((o) => o.value as RoutineVersion);
    expect(versions.map((v) => v.id)).toEqual([`daily-fret:r1@${later.updatedAt}:new`]);
    expect(versions[0]?.routine.tasks.map((t) => t.id)).toContain('new');
    expect(out.cursor).toEqual({ at: later.updatedAt, day: '2026-07-04', ids: ['spider', 'new'], note: true, days: ['2026-07-01', '2026-07-02', '2026-07-04'], routines: ['r1'] });
  });

  it('takes an older day the old site only now received, and not one cleared here', () => {
    const once = catchUp(file, moved(), cursor, later.updatedAt);
    const here = apply(moved(), once.ops);
    delete (here.days as Record<string, unknown>)['2026-07-01'];
    const late = fromLegacy({ ...later, dailyLogs: { ...later.dailyLogs, '2026-06-30': { date: '2026-06-30', completedTaskIds: ['spider'] } } }, archive).file;
    const out = catchUp(late, here, once.cursor, later.updatedAt + 1);
    expect(out.ops.map((o) => [o.store, o.key])).toEqual([['days', '2026-06-30']]);
    expect(out.cursor).toEqual({ ...once.cursor, at: later.updatedAt + 1, days: ['2026-06-30', '2026-07-01', '2026-07-02', '2026-07-04'] });
    // A cursor from before days were listed takes neither, and lists them for next time.
    const { days, ...unlisted } = once.cursor;
    expect(days).toHaveLength(3);
    const old = catchUp(late, here, unlisted, later.updatedAt + 1);
    expect(old.ops).toEqual([]);
    expect(old.cursor).toEqual(out.cursor);
  });

  it('brings a note written later on a day already caught up, once', () => {
    const here = apply(moved(), catchUp(file, moved(), cursor, later.updatedAt).ops);
    const days = here.days as Record<string, DayLog>;
    delete days['2026-07-04']?.note;
    const midday = { at: later.updatedAt - 1, day: '2026-07-04', ids: ['spider', 'new'], note: false };
    const out = catchUp(file, here, midday, later.updatedAt);
    expect(out.marks).toBe(0);
    expect(out.ops).toEqual([{ store: 'days', key: '2026-07-04', value: { ...days['2026-07-04'], note: 'F rings now' } }]);
    // Removed here after it came across, it stays removed.
    expect(catchUp(file, here, out.cursor, later.updatedAt + 1).ops).toEqual([]);
  });

  it('adds nothing the second time', () => {
    const once = catchUp(file, moved(), cursor, later.updatedAt);
    const here = apply(moved(), once.ops);
    const twice = catchUp(file, here, once.cursor, later.updatedAt);
    expect(twice.ops).toEqual([]);
    expect(twice.cursor).toEqual(once.cursor);
  });

  it('without a cursor, adds only days this account lacks and leaves a deleted routine deleted', () => {
    const here = moved();
    delete (here.routines as Record<string, unknown>).r1;
    here.history.gone = { id: 'gone', routineId: 'r1', reason: 'delete', at: 1, routine: first.stores.routines?.r1 as Routine };
    const out = catchUp(file, here, undefined, later.updatedAt);
    expect(out.ops.some((o) => o.store === 'routines')).toBe(false);
    // The tick undone here since the first move doesn't come back.
    expect(out.ops.filter((o) => o.store === 'days').map((o) => o.key)).toEqual(['2026-07-04']);
  });
});
