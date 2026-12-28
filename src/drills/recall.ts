/**
 * What the player remembers, question by question: a right answer waits longer before it is asked again, a miss comes
 * back the same day (the SM-2 method). Time and chance are arguments, so the rules can be tested.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** One question as remembered. */
export type Memory = {
  /** Right answers in a row, each on or after its due time. */
  streak: number;
  /** How fast the wait grows, 1.3 to 2.8. */
  ease: number;
  /** The wait after `last`, and when that ends (ms). */
  interval: number;
  due: number;
  last: number;
  seen: number;
  lapses: number;
};
export type Recall = Record<string, Memory>;

const EASE = { start: 2.2, min: 1.3, max: 2.8 };
/** A little under a day, so tomorrow's practice meets it even when it starts earlier. */
const FIRST_WAIT = 20 * HOUR;
const SECOND_WAIT = 3 * DAY;
const LEAST_GROWTH = 1.4;
const MISS_WAIT = 10 * MINUTE;
const MAX_WAIT = 180 * DAY;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** A stored memory if every number in it is one. A file or an old device can hold anything, and a NaN would never come due. */
function sound(v: unknown): Memory | null {
  if (!v || typeof v !== 'object') return null;
  const { streak, ease, interval, due, last, seen, lapses } = v as Record<keyof Memory, unknown>;
  const all = [streak, ease, interval, due, last, seen, lapses];
  if (!all.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return null;
  const m = v as Memory;
  return { streak: m.streak, ease: clamp(m.ease, EASE.min, EASE.max), interval: Math.min(m.interval, MAX_WAIT), due: m.due, last: m.last, seen: m.seen, lapses: m.lapses };
}

export function asRecall(v: unknown): Recall {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).flatMap(([id, m]) => { const ok = sound(m); return ok ? [[id, ok]] : []; }));
}

/** A question's memory after one answer. */
export function remember(prev: Memory | undefined, ok: boolean, slow: boolean, now: number): Memory {
  const m = prev ?? { streak: 0, ease: EASE.start, interval: 0, due: 0, last: 0, seen: 0, lapses: 0 };
  const seen = m.seen + 1;
  if (!ok) return { streak: 0, ease: Math.max(EASE.min, m.ease - 0.2), interval: MISS_WAIT, due: now + MISS_WAIT, last: now, seen, lapses: m.lapses + 1 };
  // Right before its time: it is known today, which says nothing about the longer wait.
  if (m.seen > 0 && now < m.due) return { ...m, last: now, seen };
  const streak = m.streak + 1;
  const ease = clamp(m.ease + (slow ? -0.1 : 0.05), EASE.min, EASE.max);
  const wait = streak === 1 ? FIRST_WAIT : streak === 2 ? SECOND_WAIT : Math.round(m.interval * ease);
  // Right on time never waits less than last time: slow answers that did kept a slow player on the same thirty questions.
  const least = Math.max(FIRST_WAIT, Math.round(m.interval * LEAST_GROWTH));
  const interval = Math.min(MAX_WAIT, Math.max(least, slow ? Math.round(wait * 0.6) : wait));
  return { streak, ease, interval, due: now + interval, last: now, seen, lapses: m.lapses };
}

/** Two devices each answered their own questions: each keeps its latest answer. Returns `mine` itself when nothing changes, and sorted keys, so two devices settle on one text. */
export function mergeRecall(mine: unknown, theirs: unknown): Recall {
  const a = asRecall(mine);
  const b = asRecall(theirs);
  const ids = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const merged = Object.fromEntries(ids.map((id) => [id, (b[id]?.last ?? -1) > (a[id]?.last ?? -1) ? b[id] : a[id]])) as Recall;
  return JSON.stringify(merged) === JSON.stringify(mine) ? (mine as Recall) : merged;
}

/** Lower is weaker. */
const strength = (m: Memory) => m.ease - m.lapses * 0.15 + m.streak * 0.05;

function shuffled<T>(ids: readonly T[], rand: () => number): T[] {
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Questions lined up at a time, and how many of them may be ones missed before or new. */
const BATCH = 10;
const WEAK_EACH = 3;
const NEW_EACH = 5;
/** Where in the line a new question goes even when enough is due to fill it, so learning never stops at what is already met. */
const NEW_AT = [3, 7];

/**
 * The next questions: what is due, longest overdue first, then the weakest of those missed before, then new ones a few
 * at a time, stage by stage. Known ones that aren't due only fill what is left: asked early they teach nothing, and
 * put ahead of the new ones they kept a third of the circle unasked after a month.
 */
function pick(stages: readonly (readonly string[])[], recall: Recall, now: number, not: ReadonlySet<string>, rand: () => number): string[] {
  const left = stages.map((s) => s.filter((id) => !not.has(id)));
  const met = left.flat().flatMap((id) => { const m = recall[id]; return m ? [{ id, m }] : []; });
  const due = met.filter(({ m }) => m.due <= now).sort((a, b) => a.m.due - b.m.due);
  // Shuffled first, so equally known ones take turns.
  const early = shuffled(met.filter(({ m }) => m.due > now), rand).sort((a, b) => strength(a.m) - strength(b.m));
  const weak = early.filter(({ m }) => m.lapses > 0 && m.streak < 3).slice(0, WEAK_EACH);
  const fresh = left.flatMap((s) => shuffled(s.filter((id) => !recall[id]), rand));
  const line = [...due.map((x) => x.id), ...weak.map((x) => x.id)];
  NEW_AT.forEach((at, i) => { const id = fresh[i]; if (id && line.length > at) line.splice(at, 0, id); });
  line.push(...fresh.slice(0, NEW_EACH), ...early.map((x) => x.id), ...fresh);
  return [...new Set(line)].slice(0, BATCH);
}

/** A miss comes back after this many other questions, at most twice a run. */
export const AGAIN_AFTER = 3;
const AGAIN_MAX = 2;

/** One run of questions: the line of what comes next, with misses put back into it. */
export class Run {
  private queue: string[] = [];
  private readonly missed = new Map<string, number>();
  private readonly asked = new Set<string>();
  private readonly right = new Set<string>();
  private readonly stages: readonly (readonly string[])[];
  private readonly recall: Recall;
  private readonly rand: () => number;

  constructor(stages: readonly (readonly string[])[], recall: Recall, now: number, rand: () => number = Math.random) {
    this.stages = stages;
    this.recall = { ...recall };
    this.rand = rand;
    this.fill(now);
  }

  /** Lines up more questions behind what is waiting, never `last` straight after itself. */
  private fill(now: number, last = '') {
    const more = (not: Iterable<string>) => this.queue.push(...pick(this.stages, this.recall, now, new Set([...not, ...this.queue, last]), this.rand));
    more(this.right);
    if (this.queue.length >= AGAIN_AFTER) return;
    // Nearly everything has been answered right in one run: round again.
    this.right.clear();
    more([]);
  }

  get current(): string {
    return this.queue[0] as string;
  }

  /**
   * Takes the answer to `current` and moves on. Returns the question's new memory the first time a run asks it: a miss
   * put right a minute later was read off the screen, so it doesn't count as remembered.
   */
  answer(ok: boolean, slow: boolean, now: number): Memory | null {
    const id = this.queue.shift() as string;
    const first = !this.asked.has(id);
    this.asked.add(id);
    const kept = first ? remember(this.recall[id], ok, slow, now) : null;
    if (kept) this.recall[id] = kept;
    if (ok) this.right.add(id);
    const times = this.missed.get(id) ?? 0;
    // Refilled before a miss goes back in, so it has questions to wait behind.
    if (this.queue.length < (ok ? 1 : AGAIN_AFTER)) this.fill(now, id);
    if (!ok && times < AGAIN_MAX) {
      this.missed.set(id, times + 1);
      this.queue.splice(AGAIN_AFTER, 0, id);
    }
    return kept;
  }
}
