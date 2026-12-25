import { chordsBy, MODULES, pairsFor } from '../plan/curriculum';
import { knownChordsOf, type LibraryState } from '../store/library';
import { CHORD_DRILLS, dateKey } from '../store/model';
import { GATE, perMinute } from './awards';
import { placeOf, taskIndex } from './derive';

/** solid: heard (or at the gate) lately; lapsed: heard, but not for three weeks; near: some heard, short of done; claimed: on the player's word. */
export type SkillState = 'solid' | 'lapsed' | 'near' | 'claimed' | 'todo';
export type Skill = {
  kind: 'shapes' | 'pair' | 'song';
  title: string;
  state: SkillState;
  /** Shapes: chords heard of the module's chords. Pairs: the best clean changes a minute, against the gate. */
  have?: number;
  need?: number;
};
export type JourneyModule = { n: number; title: string; state: 'done' | 'now' | 'later'; skills: Skill[]; done: number };
export type JourneyView = { place: number | null; modules: JourneyModule[] };

/** A skill with no result for this many days reads as lapsed. */
const LAPSE_DAYS = 21;

const shapesTitle = (chords: readonly string[]) => `${chords.join(', ')} shape${chords.length > 1 ? 's' : ''}`;
const keyOf = (chords: readonly string[]) => [...chords].sort().join('|');

/** Each module's skills, judged from the day logs: measured results win, the player's word fills the rest. */
export function journeyView(s: LibraryState, now: Date): JourneyView {
  const index = taskIndex(s);
  const today = dateKey(now);
  const since = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - LAPSE_DAYS));
  const known = new Set(knownChordsOf(s));

  const chordLast = new Map<string, string>();
  const pairs = new Map<string, { best: number; last: string }>();
  const songLast = new Map<string, string>();
  const days = [...s.days.values()].filter((d) => d.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  for (const d of days) {
    for (const [id, m] of Object.entries(d.marks)) {
      const t = index.get(id)?.task;
      if (!t) continue;
      if (t.drill === 'song' && !m.hand) songLast.set(t.title.toLowerCase(), d.date);
      // A zero score heard nothing, so it can't count a shape as played.
      if (!CHORD_DRILLS.includes(t.drill) || !m.score?.value) continue;
      for (const c of t.chords ?? []) chordLast.set(c, d.date);
      if (t.chords?.length === 2 && perMinute(t, m)) {
        const k = keyOf(t.chords);
        pairs.set(k, { best: Math.max(pairs.get(k)?.best ?? 0, m.score.value), last: d.date });
      }
    }
  }

  const place = placeOf(s);
  const modules = MODULES.map((m): JourneyModule => {
    const heard = m.chords.filter((c) => chordLast.has(c));
    const fresh = heard.every((c) => (chordLast.get(c) ?? '') >= since);
    const skills: Skill[] = [
      {
        kind: 'shapes',
        title: shapesTitle(m.chords),
        state: heard.length === m.chords.length ? (fresh ? 'solid' : 'lapsed') : heard.length > 0 ? 'near' : m.chords.every((c) => known.has(c)) ? 'claimed' : 'todo',
        have: heard.length,
        need: m.chords.length,
      },
      ...pairsFor(m.n).map(([a, b]): Skill => {
        const r = pairs.get(keyOf([a, b]));
        const state: SkillState = r ? (r.last < since ? 'lapsed' : r.best >= GATE ? 'solid' : 'near') : known.has(a) && known.has(b) ? 'claimed' : 'todo';
        return { kind: 'pair', title: `${a}↔${b} changes`, state, have: r?.best, need: GATE };
      }),
    ];
    if (m.song) {
      const last = songLast.get(m.song.title.toLowerCase());
      skills.push({ kind: 'song', title: m.song.title, state: last ? (last >= since ? 'solid' : 'lapsed') : m.chords.every((c) => known.has(c)) ? 'claimed' : 'todo' });
    }
    return {
      n: m.n,
      title: m.title,
      state: place === null || m.n > place ? 'later' : m.n === place ? 'now' : 'done',
      skills,
      done: skills.filter((k) => k.state === 'solid' || k.state === 'claimed').length,
    };
  });
  return { place, modules };
}

/** Known chords after marking module `n` known: every chord the course teaches up to it, added to the ones held. */
export const claimChords = (s: LibraryState, n: number) => [...new Set([...knownChordsOf(s), ...chordsBy(n)])];

/** A claim on `n`: the chords to hold, and the ones it adds, which Undo takes back alone. */
export const claimDelta = (s: LibraryState, n: number) => {
  const held = new Set(knownChordsOf(s));
  const next = claimChords(s, n);
  return { next, added: next.filter((c) => !held.has(c)) };
};

/** Undoing a claim drops only the chords it added, so a chord learned since stays known. */
export const unclaim = (s: LibraryState, added: readonly string[]) => knownChordsOf(s).filter((c) => !added.includes(c));


/** The modules a claim on `n` newly marks known: from the first one not already held up to `n`. */
export const claimFrom = (s: LibraryState, n: number) => {
  const place = placeOf(s);
  return place === null ? 1 : Math.min(place + 1, n);
};
