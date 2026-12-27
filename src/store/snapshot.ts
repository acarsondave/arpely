import type { EarLog } from '../ear/path';
import { isEarKey } from './earLog';
import type { Reader } from './db';
import type { LibraryState } from './library';
import { QUICK_MINUTES, type Onboarding, type Undo } from './model';

/** The library as stored, read through one transaction. */
export async function snapshot(r: Reader): Promise<LibraryState> {
  const [routines, days, history, active, undo, onboarding, quick, quickMinutes, takes, known, jotter, film, finder, playback, quiz, metas] = await Promise.all([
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
    r.entries('meta'),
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
    earLog: Object.assign({}, ...Object.entries(metas).flatMap(([key, v]) => (isEarKey(key) ? [v] : []))) as EarLog,
  };
}

const isStanding = (v: unknown): v is { at: number; pips: number } =>
  typeof v === 'object' && v !== null && Number.isInteger((v as { at?: unknown }).at) && Number.isInteger((v as { pips?: unknown }).pips);
