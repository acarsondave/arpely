import type { Task } from '../store/model';

/**
 * A task's name as it reads under its group's caption, which already says the group. A strum task moved from
 * Daily Fret is stored as "6/8 Strumming · 6/8 Strumming 1" (the part after the dot names its pattern), so
 * the group goes from there too: "Pattern 1".
 */
export function nameInGroup({ title, group, drill }: Pick<Task, 'title' | 'group' | 'drill'>): string {
  if (!group) return title;
  const name = title.startsWith(`${group} · `) ? title.slice(group.length + 3) : title;
  const n = drill === 'pattern' && name.startsWith(`${group} `) ? name.slice(group.length + 1) : '';
  return /^\d+$/.test(n) ? `Pattern ${n}` : name;
}
