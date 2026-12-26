import { APP_PATHS } from './paths';
import { setSessionPlan, type SessionPlan } from '../plan/session';
import { saveRun, type Run } from '../plan/run';
import { scriptInput } from '../audio/browser';
import { scriptCamera } from './camera';
import type { InputScript } from '../audio/scripted';
import { TUNE_TAKE, TUNER_TAKE } from './tunerFixtures';
import { BOX_LICK, LIBRARY, SONG_TAB_ROWS } from '../riffs/model';
import { deleteDb, openDb, type Op, type UserRiff } from '../store/db';
import { dateKey, type Mark, type Onboarding, type Routine } from '../store/model';
import { COMPLETED, LIVE_MIC, MIN, MODULE6, MODULE6_TASKS, MODULE6_TODAY, OTHERS, TODAY_TASKS, daysBefore, history, routine, task, today, todayCase, type Fixture } from './fixtureDays';
import { COACHED_TASKS, PRACTICE_TASKS, coached, sixth } from './coachedFixtures';
import { COACHED_TIGHT } from './coachedTight';
import { known } from './known';
import { drillTuning } from './guitarPitch';
import { tuningNamed } from '../audio/tunings';
import { CHORD_CASES } from './chordCases';
import { CHANGES, CIRCLE_TASK, EAR_TASK, FINDER_LADDER, FINDER_TASK, PLAYBACK_LEVEL, PLAYBACK_TASK, CHORDTYPE_TASK, NEXTCHORD_TASK, SCALES_TASK, SPIDER_TASK, PATTERN_LIVE, PATTERN_RESULTS, TIMING_LIVE, TIMING_RESULTS, PICKING_LIVE, PICKING_RESULTS, pickingCase, chordCase, patternCase, timingCase } from './drillFixtures';

/**
 * Fixture mode: `?case=<id>&theme=<light|dark>&state=<state>` opens the app on
 * fixed sample data, so a screen can be looked at or photographed in a known state. It replaces the
 * practice saved at that address. Loaded only by the dev
 * server and `vite build --mode fixture`; production bundles never contain it.
 */

/** Each pair's last ten clean counts, oldest first, the last one yesterday. */
const PAIR_RUNS: Record<string, number[]> = {
  t4a: [18, 20, 22, 21, 25, 26, 28, 27, 31, 26],
  t4b: [14, 17, 19, 22, 21, 24, 25, 28, 27, 26],
  t4c: [11, 12, 15, 16, 18, 19, 21, 22, 24, 23],
};
/** Module 5's pairs, logged before this module's runs. */
const MODULE5 = routine('module-5', 'Module 5', ['E', 'Em', 'Am'], [
  task('m5a', 'E ↔ Em', 'changes', MIN, { chords: ['E', 'Em'] }),
  task('m5b', 'Am ↔ E', 'changes', MIN, { chords: ['Am', 'E'] }),
]);

/** Progress overview (s4): Today's history plus One-Minute Changes. */
const progressCase = (now: Date): Fixture => {
  const byDate = new Map((todayCase(now).days ?? []).map((d) => [d.date, d]));
  const put = (n: number, id: string, value: number, clean?: number) => {
    const date = daysBefore(now, n);
    const day = byDate.get(date) ?? { date, marks: {} };
    byDate.set(date, { ...day, marks: { ...day.marks, [id]: { at: 0, seconds: MIN, score: { text: `${value}/min`, fill: value / 41, value, unit: '/min', ...(clean !== undefined && { reps: 'c'.repeat(clean) + 'p'.repeat(value - clean) }) } } } });
  };
  // Grades were kept from each pair's third run on.
  for (const [id, values] of Object.entries(PAIR_RUNS)) values.forEach((v, i) => put(values.length - i, id, v, i < 2 ? undefined : Math.round(v * (0.58 + i * 0.03))));
  put(40, 'm5a', 44);
  put(41, 'm5b', 36);
  return { path: APP_PATHS.progress, routines: [MODULE6, MODULE5], active: MODULE6.id, onboarding: COMPLETED, days: [...byDate.values()] };
};

/** A routine from long ago whose pair's name is as wide as a chord name gets (Progress's 320px label). */
const MODULE3 = routine('module-3', 'Module 3', ['Fmaj7', 'Bm7b5'], [task('m3a', 'Fmaj7 ↔ Bm7b5', 'changes', MIN, { chords: ['Fmaj7', 'Bm7b5'] })]);

/**
 * Progress "By lane" with a week of very unlike days: today is 40 seconds over three lanes (picking,
 * chords, changes), yesterday 12 minutes of picking alone, so the bars' minutes labels are fractions
 * beside whole numbers. The long old pair sits 75 days back, under One-Minute Changes. The
 * other days stay as s4 has them, so the streak is unchanged.
 */
const shortWeekCase = (now: Date): Fixture => {
  const base = progressCase(now);
  const sprint = { t1: { at: 0, seconds: 15 }, t2: { at: 0, seconds: 15 }, t4a: { at: 0, seconds: 10 } };
  const stretch = { t1: { at: 0, seconds: 12 * MIN } };
  const days = (base.days ?? []).map((d) => (d.date === dateKey(now) ? { ...d, marks: sprint } : d.date === daysBefore(now, 1) ? { ...d, marks: stretch } : d));
  days.push({ date: daysBefore(now, 75), marks: { m3a: { at: 0, seconds: MIN, score: { text: '29 clean', fill: 29 / 41, value: 29, unit: 'clean' } } } });
  return { ...base, routines: [...(base.routines ?? []), MODULE3], days };
};

/**
 * session.tsx ROWS, the summary's: every task heard and scored but G ⇄ D (heard, not counted) and C ⇄ D
 * (skipped); Fade Into You is played in the case, on the clock. The times add up to its 18:40.
 */
const SUMMARY: Run['results'] = {
  t1: { outcome: 'done', seconds: 90, score: { value: '92', unit: '%' } },
  t2: { outcome: 'done', seconds: 150, score: { value: '44', unit: 'clean', best: true, reps: 'c'.repeat(38) + 'p'.repeat(6) } },
  t3: { outcome: 'done', seconds: 90, score: { value: '38', unit: 'clean', reps: 'c'.repeat(27) + 'p'.repeat(11) } },
  t4a: { outcome: 'done', seconds: 75, score: { value: '26', unit: '/min', reps: 'c'.repeat(19) + 'p'.repeat(7) } },
  t4b: { outcome: 'uncounted', seconds: 75, score: { value: '14', unit: '/min' } },
  t4c: { outcome: 'skipped', seconds: 0 },
  t5: { outcome: 'done', seconds: 165, score: { value: '78', unit: '%' } },
  t6: { outcome: 'done', seconds: 180, score: { value: '9', unit: 'found' } },
};

/** A 5:00 spider walk with no drill of its own (session.tsx Timed). */
const RIFF: UserRiff = { ...BOX_LICK, id: 'riff-box', speed: 60, updatedAt: Date.UTC(2026, 11, 1) };
const DAY_MS = 86_400_000;
/** The library's riffs, played on the days its cards name (Today, then back through the week). */
const SHELF = (now: number): UserRiff[] => LIBRARY.map((r, i) => ({
  id: `riff-${i}`, name: r.name, bpm: r.bpm, slots: r.bars * 8, bar: 8, notes: r.notes, speed: r.speed ?? 60,
  ...(r.clean === undefined ? {} : { clean: r.clean / 100, playedAt: now - ([0, 1, 3, 4, 5][i] ?? 0) * DAY_MS }),
  updatedAt: now - i * 60_000,
}));

/** Eight bars of Stand By Me tab, saved as that song's tab. */
const SONG_TAB: UserRiff = {
  id: 'riff-sbm', name: 'Stand By Me', bpm: 236, slots: 64, bar: 8, speed: 60, songId: 'stand-by-me', updatedAt: Date.UTC(2026, 11, 1),
  notes: SONG_TAB_ROWS.flatMap((r) => r.notes.map((n) => ({ ...n, t: n.t + (r.from - 1) * 8 }))),
};

const SPIDER = task('spider', 'Spider walk', 'none', 5 * MIN);

/** Quick (session.tsx CoachSummary quick): the four tasks the summary lists, 9:10 played between them. */
const QUICK_TASKS = PRACTICE_TASKS.filter((t) => ['t2', 't4a', 't4b', 't5'].includes(t.id));
const QUICK_SUMMARY: Run['results'] = {
  t2: { outcome: 'done', seconds: 180, score: { value: '44', unit: 'clean', best: true } },
  t4a: { outcome: 'done', seconds: 120, score: { value: '26', unit: '/min' } },
  t4b: { outcome: 'uncounted', seconds: 90, score: { value: '14', unit: '/min' } },
  t5: { outcome: 'done', seconds: 160, score: { value: '78', unit: '%' } },
};

/** A short rest follows a task under a minute (plan/run.ts restAfter): G Chord Perfect as a 45 second stretch. */
const SHORT_REST_TASKS = PRACTICE_TASKS.map((t) => (t.id === 't2' ? { ...t, seconds: 45 } : t));

const MIC_ANSWER: Record<string, InputScript['permission']> = { requesting: 'prompt', blocked: 'denied', ended: 'denied' };

const ONBOARD_CHORDS: Record<string, { chords: string[]; heard: string[] }> = {
  pick: { chords: ['E', 'A'], heard: [] },
  detected: { chords: ['E', 'A', 'D', 'G', 'Em', 'Am', 'C'], heard: ['G', 'C'] },
  none: { chords: ['F', 'B7'], heard: [] },
  // Fmaj7 places you at Module 7, the module with a song, so the ready step draws its song block.
  song: { chords: ['E', 'A', 'D', 'G', 'Em', 'Am', 'C', 'Fmaj7'], heard: ['G', 'C'] },
};

const TIMED_STATES: Record<string, true> = { running: true, paused: true, ended: true, skipped: true, counted: true, coached: true };
const SETUP_CAPO: Record<string, number> = { open: 0, capo: 2, 'capo-open': 2 };

/** tasks.tsx B2Quick: D Chord Perfect, G ↔ C, C ↔ D and 6/8 Strumming are the remembered pick. */
const QUICK_PICK: Record<string, string[]> = {
  remembered: ['t3', 't4a', 't4c', 't5'],
  none: [],
  all: MODULE6_TASKS.map((t) => t.id),
};

const onboarding = (step: Onboarding['step'], state: string): Fixture => {
  // Step 1 has no chords yet; step 3 keeps what step 2 detected, or adds Fmaj7 for the song.
  const picked = step === 1 ? { chords: [], heard: [] } : known(ONBOARD_CHORDS, step === 3 && state !== 'song' ? 'detected' : state);
  return { routines: [], onboarding: { status: 'open', step, module: null, mic: state !== 'nomic', ...picked } };
};

/** Case id to its data. Interactions a state needs (an open menu, a resumed session) are up to whoever opens it. */
function filmCase(now: Date, camera: 'live' | 'denied'): Fixture {
  const plan: SessionPlan = { mode: 'task', routineId: MODULE6.id, routineName: 'Module 6', tasks: [SPIDER], createdAt: now.getTime() };
  return { ...todayCase(now, MODULE6), path: APP_PATHS.practice, plan, mic: LIVE_MIC, film: 'on', filmEvery: true, camera };
}

const CASES: Record<string, (now: Date, state: string) => Fixture> = {
  'b2-today': (now) => ({ ...todayCase(now), mic: LIVE_MIC }),
  // S4Desk's Recordings card lists the newest three takes.
  s4: (now) => ({ ...progressCase(now), takes: 3 }),
  // Progress with a 40 second three-lane day beside a 12 minute one-lane day, and a long old pair; the week is the current one, so yesterday is in it from Tuesday on.
  's4-short-week': shortWeekCase,
  'b4-history': (now) => ({ ...progressCase(now), path: `${APP_PATHS.progress}?view=history` }),
  'b4-awards': (now) => ({ ...progressCase(now), path: `${APP_PATHS.progress}?view=awards` }),
  // progress.tsx B4Journey: Module 6 placed by the routine; unset has no course chord to place it by.
  'b4-journey': (now, s) => {
    const c = progressCase(now);
    if (s !== 'unset') return { ...c, path: `${APP_PATHS.progress}?view=journey` };
    return { ...c, path: `${APP_PATHS.progress}?view=journey`, routines: (c.routines ?? []).map((r) => ({ ...r, chords: [] })), onboarding: { ...COMPLETED, chords: [], heard: [] } };
  },
  'b2-setup': (now, s) => ({ ...todayCase(now), capo: known(SETUP_CAPO, s), mic: LIVE_MIC }),
  'b2-switcher': (now) => ({ ...todayCase(now), routines: [MODULE6_TODAY, ...OTHERS], mic: LIVE_MIC }),
  'b2-routines': (now) => ({ ...todayCase(now), routines: [MODULE6_TODAY, ...OTHERS], mic: LIVE_MIC, known: ['G', 'C', 'D', 'Em', 'Am'] }),
  // shell.tsx B2EmptyRoutine: Morning warm-up, no chords, no tasks.
  'b2-empty': (now) => ({ ...todayCase(now), routines: [{ ...OTHERS[0], tasks: [] } as Routine], active: 'warm-up', days: history(now, 22) }),
  'b2-first': () => ({ routines: [], onboarding: COMPLETED }),
  'b2-quick': (now, s) => ({ ...todayCase(now, MODULE6), quick: known(QUICK_PICK, s), mic: LIVE_MIC }),
  // routines.tsx B2Jotter: every task ticked, so the end-of-day sheet opens. Live and error are the
  // film offer answered with the camera opening or refused (tap "Film the next one");
  // plain has the offer answered before and a note already written.
  'b2-jotter': (now, s) => {
    const done = today(now, TODAY_TASKS.map((t, i): [string, number, Mark['score']] => [t.id, i < 1 ? 3 : 2, undefined]));
    const base: Fixture = { ...todayCase(now), days: [...history(now, 22), done], jotter: true, mic: LIVE_MIC };
    if (s === 'plain') return { ...base, film: 'off', days: [...history(now, 22), { ...done, note: 'D to G is finally clean at 60. Ring finger still lands late on C.' }] };
    return { ...base, camera: s === 'error' ? 'denied' : 'live' };
  },
  'b4-onboard-note': (_, s) => onboarding(1, s),
  'b4-onboard-chords': (_, s) => ({ ...onboarding(2, s), mic: LIVE_MIC }),
  'b4-onboard-ready': (_, s) => onboarding(3, s),
  // Task 4, part 2 (G ↔ D) is in hand, as session.tsx draws the coach screens. Quick picks four of the
  // routine's tasks; part 2 of its two changes is in hand.
  'b1-coach-resume': (now, s) => known<Fixture>({ default: coached(now, 4), quick: coached(now, 2, QUICK_TASKS, undefined, 'quick') }, s),
  // hint: the first listening drill with the mic not yet allowed. quiet is the voice turned off, a click.
  'b1-coach-intro': (now, s) =>
    known<Fixture>({ voice: coached(now, 4), count: coached(now, 4), hint: { ...coached(now, 4), tipSeen: false, mic: { ...LIVE_MIC, permission: 'prompt' } }, quiet: coached(now, 4) }, s),
  // Long: resting after G ↔ C, before G ↔ D. Short: after a task under a minute, before D Chord Perfect.
  'b1-coach-rest': (now, s) => known<Fixture>({ long: coached(now, 3), short: coached(now, 1, SHORT_REST_TASKS) }, s),
  // The last task in hand with every result in: ending it opens the summary. The case seeds the run's
  // results, not the day they wrote: today's mark is G Chord Perfect, played earlier in the session, and
  // with the 23 days before it makes a 24 day streak.
  'b1-coach-summary': (now, s) => ({
    ...known<Fixture>(
      {
        default: coached(now, PRACTICE_TASKS.length - 1, PRACTICE_TASKS, { ...SUMMARY, t7: { outcome: 'done', seconds: 295 } }),
        quick: coached(now, QUICK_TASKS.length - 1, QUICK_TASKS, QUICK_SUMMARY, 'quick'),
      },
      s,
    ),
    days: [{ date: daysBefore(now, 0), marks: { t2: { at: 0, seconds: 180 } } }, ...history(now, 23)],
  }),
  // session.tsx CoachEmpty: Practice opened with no session on a Module 6 that has no tasks.
  'b1-coach-empty': () => ({ path: APP_PATHS.practice, routines: [{ ...MODULE6, tasks: [] }], active: MODULE6.id, onboarding: COMPLETED, mic: LIVE_MIC }),
  'b1-timed': (now, s) => {
    // Every state but coached is the one task, moved on by the gate's actions.
    known(TIMED_STATES, s);
    if (s === 'coached') return sixth(now, SPIDER);
    const plan: SessionPlan = { mode: 'task', routineId: MODULE6.id, routineName: 'Module 6', tasks: [SPIDER], createdAt: now.getTime() };
    return { ...todayCase(now, MODULE6), path: APP_PATHS.practice, plan, mic: LIVE_MIC };
  },
  // Any drill inside a coached session, with the rail and Skip: the state is the drill's name.
  'b1-coached': (now, s) => COACHED_TIGHT[s]?.(now) ?? { ...sixth(now, known(COACHED_TASKS, s)), finder: FINDER_LADDER, playback: PLAYBACK_LEVEL },
  ...CHORD_CASES,
  'b1-timing-live': (now, s) => timingCase(now, known(TIMING_LIVE, s)),
  'b1-timing-result': (now, s) => timingCase(now, known(TIMING_RESULTS, s)),
  'b1-picking-live': (now, s) => pickingCase(now, known(PICKING_LIVE, s)),
  'b1-picking-result': (now, s) => pickingCase(now, known(PICKING_RESULTS, s)),
  'b1-patterns-live': (now, s) => patternCase(now, known(PATTERN_LIVE, s)),
  'b1-patterns-result': (now, s) => patternCase(now, known(PATTERN_RESULTS, s)),
  // theory.tsx D14: a note-circle minute on its own, answered by tap; the question is drawn at random.
  'b1-circle-live': (now) => chordCase(now, CIRCLE_TASK, { strums: [], history: true }),
  'b1-circle-result': (now) => chordCase(now, CIRCLE_TASK, { strums: [], history: true }),
  // theory.tsx D13: a note-finder minute by ear on the first-position rung; the note is drawn at random.
  'b1-finder-live': (now) => ({ ...chordCase(now, FINDER_TASK, { strums: [], history: true }), finder: FINDER_LADDER }),
  // theory.tsx D15: an interval-ear minute on its own, named by tap; the question is drawn at random.
  'b1-ear-live': (now) => chordCase(now, EAR_TASK, { strums: [], history: true }),
  'b1-ear-result': (now) => chordCase(now, EAR_TASK, { strums: [], history: true }),
  'b1-finder-result': (now) => ({ ...chordCase(now, FINDER_TASK, { strums: [], history: true }), finder: FINDER_LADDER }),
  // ear.tsx b7: a Play it back minute by ear; the phrase is drawn at random.
  'b7-playback': (now) => ({ ...chordCase(now, PLAYBACK_TASK, { strums: [], history: true }), playback: PLAYBACK_LEVEL }),
  // ear.tsx b7-tune: the check before Play it back. Listen has three strings in; off has the G 25 cents flat.
  'b7-tune': (now, s) => {
    const c = chordCase(now, PLAYBACK_TASK, { strums: [], history: true });
    return { ...c, playback: PLAYBACK_LEVEL, tuneCheck: false, mic: { ...c.mic, ...LIVE_MIC, pitch: known(TUNE_TAKE, s) } };
  },
  'b7-scales-setup': (now) => ({ ...todayCase(now, MODULE6), path: `${APP_PATHS.drills}?d=scales`, mic: LIVE_MIC }),
  'b7-scales-live': (now) => chordCase(now, SCALES_TASK, { strums: [], history: true }),
  'b7-scales-result': (now) => chordCase(now, SCALES_TASK, { strums: [], history: true }),
  'b7-spider-setup': (now) => ({ ...todayCase(now, MODULE6), path: `${APP_PATHS.drills}?d=spider`, mic: LIVE_MIC }),
  'b7-spider-live': (now) => chordCase(now, SPIDER_TASK, { strums: [], history: true }),
  'b7-spider-result': (now) => chordCase(now, SPIDER_TASK, { strums: [], history: true }),
  'b7-quiz': (now, state) => (state === 'next' ? { ...chordCase(now, NEXTCHORD_TASK, { strums: [], history: true }), known: ['C', 'F', 'G', 'Am', 'Em'], quiz: { nextchord: { at: 1, pips: 0, missed: [] } } } : chordCase(now, CHORDTYPE_TASK, { strums: [], history: true })),
  // songs/Tuner.tsx D17: half the strings tuned and A2 flat in hand, several strings at once, all six done, or the mic asked for or blocked.
  'b3-tuner': (now, s) => ({ ...todayCase(now, MODULE6), path: APP_PATHS.tuner, mic: { ...LIVE_MIC, permission: MIC_ANSWER[s] ?? 'granted', pitch: known(TUNER_TAKE, s), pitchPaced: s === 'pluck' } }),
  // A chord-changes minute started on its own, the browser asking, blocking, or blocked and run on the timer.
  // r-drill: the box lick before Start, at the ramp's 60%, the mic live and quiet; eased: after a shaky session; long: 16-slot bars (8 clicks).
  'r-drill': (now, s) => ({ ...todayCase(now, MODULE6), path: `${APP_PATHS.songs}?riff=${RIFF.id}`, riffs: [s === 'eased' ? { ...RIFF, speed: 75, clean: 0.6, playedAt: now.getTime() - DAY_MS } : s === 'long' ? { ...RIFF, bar: 16 } : RIFF], mic: LIVE_MIC }),
  // r-editor: the saved box lick open to edit.
  // r-result: the box lick after two passes.
  'r-result': (now) => ({ ...todayCase(now, MODULE6), path: `${APP_PATHS.songs}?riff=${RIFF.id}`, riffs: [{ ...RIFF, clean: 0.81, bestClean: 0.92, playedAt: now.getTime() - DAY_MS }], mic: LIVE_MIC }),
  // r-library: Songs with six riffs above the songs, or none.
  'r-library': (now, s) => ({ ...todayCase(now, MODULE6), path: `${APP_PATHS.songs}`, riffs: s === 'empty' ? [] : SHELF(now.getTime()) }),
  // r-toggle: Stand By Me with its tab saved, in Chords or Tab view; r-empty notab: Tab view, no tab yet.
  'r-toggle': (now, s) => ({ ...todayCase(now, MODULE6), path: `${APP_PATHS.songs}?song=stand-by-me${s === 'tab' ? '&tab' : ''}&flags=tabs`, riffs: [SONG_TAB] }),
  'r-empty': (now) => ({ ...todayCase(now, MODULE6), path: `${APP_PATHS.songs}?song=stand-by-me&tab&flags=tabs`, riffs: [] }),
  'r-editor': (now) => ({ ...todayCase(now, MODULE6), path: `${APP_PATHS.songs}?riff=${RIFF.id}&edit`, riffs: [RIFF] }),
  // Camera.tsx B3Film/B3Rec: a filming day opens the session with "Film today?"; error has the camera
  // refused. Rolling is the same session after Film is tapped, the pill in the header.
  'b3-film': (now, s) => filmCase(now, known({ ask: 'live', error: 'denied' } as const, s)),
  'b3-rec': (now, s) => filmCase(now, known({ rolling: 'live' } as const, s)),
  'b1-mic': (now, s) => {
    const plan: SessionPlan = { mode: 'task', routineId: MODULE6.id, routineName: 'Module 6', tasks: [CHANGES], createdAt: now.getTime() };
    return { ...todayCase(now, MODULE6), path: APP_PATHS.practice, plan, mic: { ...LIVE_MIC, permission: known(MIC_ANSWER, s) } };
  },
};

/** Replaces the device's data with the case's, sets the theme, and moves to the case's page. */
export async function loadFixture(search: string) {
  const q = new URLSearchParams(search);
  const id = q.get('case') ?? '';
  const make = CASES[id];
  if (!make) throw new Error(`Fixture: no case "${id}". Known: ${Object.keys(CASES).join(', ')}`);
  const f = make(new Date(), q.get('state') ?? '');

  const theme = q.get('theme') === 'light' ? 'light' : 'dark';
  document.documentElement.classList.toggle('light', theme === 'light');
  document.documentElement.classList.toggle('dark', theme === 'dark');

  // A fixture is the whole device state, so whatever an earlier visit saved goes first.
  sessionStorage.clear();
  await deleteDb();
  const db = await openDb();
  const ops: Op[] = [
    ...(f.routines ?? []).map((r): Op => ({ store: 'routines', key: r.id, value: r })),
    ...(f.days ?? []).map((d): Op => ({ store: 'days', key: d.date, value: d })),
    ...(f.riffs ?? []).map((r): Op => ({ store: 'riffs', key: r.id, value: r })),
  ];
  if (f.active) ops.push({ store: 'meta', key: 'active', value: f.active });
  if (f.onboarding) ops.push({ store: 'meta', key: 'onboarding', value: f.onboarding });
  if (f.quick) ops.push({ store: 'meta', key: 'quick', value: { [MODULE6.id]: f.quick } });
  if (f.capo ?? q.get('capo')) ops.push({ store: 'prefs', key: 'capo', value: f.capo ?? Number(q.get('capo')) });
  const tuning = q.get('tuning') ?? 'Standard';
  ops.push({ store: 'prefs', key: 'tuning', value: tuning });
  // Every case but the check itself was checked in tune a minute ago, so a note drill opens on its drill.
  if (f.tuneCheck !== false) ops.push({ store: 'prefs', key: 'tuneCheck', value: { at: Date.now() - 60_000, tuning: drillTuning(tuningNamed(tuning)).name, cents: Array(6).fill(0) } });
  // Footage counts the clips themselves, so a case's takes are seeded as clips.
  for (let i = 0; i < (f.takes ?? 0); i++) {
    const video = new Blob([], { type: 'video/webm' });
    ops.push({ store: 'clips', key: `seed-${i}`, value: { id: `seed-${i}`, check: 'seed', at: Date.now() - i * 60_000, view: 0, seconds: 25, video, lane: i % 2 ? 'songs' : undefined } });
  }
  if (f.known) ops.push({ store: 'meta', key: 'knownChords', value: f.known });
  if (!f.jotter) ops.push({ store: 'meta', key: 'jotterOffered', value: dateKey(new Date()) });
  if (f.film) ops.push({ store: 'meta', key: 'film', value: f.film });
  if (f.filmEvery) ops.push({ store: 'prefs', key: 'filmSchedule', value: { mode: 'every', days: Array(7).fill(false) } });
  if (f.finder) ops.push({ store: 'meta', key: 'finder', value: f.finder });
  if (f.playback) ops.push({ store: 'meta', key: 'playback', value: f.playback });
  if (f.quiz) ops.push({ store: 'meta', key: 'quiz', value: f.quiz });
  // Any case can draw the other headstock: &headstock=inline.
  if (q.get('headstock') === 'inline') ops.push({ store: 'prefs', key: 'tunerHeadstock', value: 'inline' });
  // The one-time mic tip shows only where the case draws it.
  ops.push({ store: 'prefs', key: 'micTipSeen', value: f.tipSeen ?? true });
  await db.commit(ops);
  db.close();

  if (f.mic) await scriptInput(f.mic);
  if (f.camera) scriptCamera(f.camera);
  if (f.plan) setSessionPlan(f.plan);
  if (f.run) saveRun(f.run);
  // A case's own query (?riff=…) keeps the case's after it.
  const path = f.path ?? APP_PATHS.today;
  window.history.replaceState(null, '', path.includes('?') ? `${path}&${search.slice(1)}` : `${path}${search}`);
}
