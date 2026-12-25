import type { TodayView } from './derive';

/** Coached runs what is still open today, or the whole routine again once everything is ticked. */
export const coachedTasks = (v: TodayView) => {
  const tasks = v.routine?.tasks ?? [];
  const open = tasks.filter((t) => !v.done.has(t.id));
  return open.length ? open : tasks;
};
