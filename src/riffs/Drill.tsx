import './riffs.css';
import { useEffect, useRef, useState } from 'react';
import { CaretLeft, CaretRight, PencilSimple, Repeat, X } from '../ui/icons';
import { useKeepAwake } from '../app/keepAwake';
import { useInputState, useMicLease } from '../audio/browser';
import { useNewPair } from '../audio/headphonePair';
import { useHeardNotes } from '../audio/notes';
import { useRiffClock } from '../audio/riffClock';
import { APP_PATHS } from '../app/paths';
import { navigate } from '../app/router';
import { useShortcuts } from '../app/shortcuts';
import type { UserRiff } from '../store/db';
import { getPref } from '../store/prefs';
import { Button } from '../ui/Button';
import { Kbd } from '../ui/Kbd';
import { useDesktop, useLowPhone, useNarrowPhone, useTallDesk } from '../ui/media';
import { useSidewaysPhone } from '../ui/orientation';
import { Foot } from '../practice/drillFoot';
import { GuitarTag } from '../app/GuitarTag';
import { HeadphoneSheet } from '../app/HeadphoneSheet';
import { MetronomeToggle } from '../ui/MetronomeToggle';
import { Cue, cueSentence, isQuiet, restartSound } from './Cue';
import { Chip, Shell, Stats } from './drillParts';
import { RAMP, clamp, restartPass, startFollow, unscored, type Follow } from './follow';
import { useKeptPulse } from './keptPulse';
import { saveRiff } from './mine';
import { NAMING_SEC, hearAt, sweep } from './playhead';
import { Again, HearIt, HearProblem, StartPause } from './DrillButtons';
import { RiffResult } from './Result';
import { useRiffRecord } from './riffRecord';
import { addOffset, addPass, emptyTally, summarise } from './session';
import { beatOf, beatsIn, countInFor, countInSlots, startSpeed } from './startSpeed';
import { beatIn, beatsPerMinute, countRow, grainOf } from './count';
import { handAt } from './hand';
import { finger, pitch, twins, type Live, type Note } from './model';
import { Fretboard, TabStaff } from './tab';
import { TempoBlock } from './Tempo';
import { riffEditPath } from './paths';
import { usePlayback } from './usePlayback';

export { NEW_RIFF, RIFF_EDIT, RIFF_PARAM, riffPath } from './paths';

/*
 * One loop of tab under a playhead on the mic's clock, the fretboard for the note in hand, and
 * a tempo that steps up after clean passes (follow.ts).
 */

const STRING_OPEN = [64, 59, 55, 50, 45, 40];
/** The fret a heard pitch sits at on the string the tab wanted, for the struck-through ghost; null off the neck. */
const fretOn = (s: number, midi: number) => {
  const f = midi - (STRING_OPEN[s] ?? 0);
  return f >= 0 && f <= 24 ? f : null;
};

type Phase = 'idle' | 'running' | 'paused' | 'done';

/** Storage failing mid-drill must not stop the drill; it surfaces like every other write failure. */
function savePlayed(riff: UserRiff) {
  saveRiff({ ...riff, playedAt: Date.now() }).catch((e: unknown) => queueMicrotask(() => { throw e; }));
}

export function RiffDrill({ riff }: { riff: UserRiff }) {
  const desk = useDesktop();
  const tall = useTallDesk();
  // Under 720 tall (a 360x640 Android) the stack runs about 20px past its room and the chips sit under Start.
  const low = useLowPhone();
  const sideways = useSidewaysPhone();
  const narrow = useNarrowPhone();
  const lease = useMicLease();
  const input = useInputState();
  const [phase, setPhase] = useState<Phase>('idle');
  // The session opens where the rules put it (startSpeed.ts); "auto" shows until the player steps it.
  const [opening] = useState(() => startSpeed(riff, Date.now()));
  const [auto, setAuto] = useState(opening.auto);
  const [follow, setFollow] = useState<Follow>(() => startFollow(riff, opening.speed));
  const [bar, setBar] = useState<number | null>(null);
  const [pulse, stepPulse] = useKeptPulse(riff.id);
  const [counting, setCounting] = useState(true);
  /** One run of the clock: a new one on Again, the count-in switch, and a tempo or loop change by hand. */
  const [run, setRun] = useState({ n: 0, count: true });
  const [seen, setSeen] = useState(0);
  const [tally, setTally] = useState(emptyTally);
  // The result compares against how the riff stood before this session; saving passes moves those.
  const [before] = useState(() => ({ last: riff.clean, best: riff.bestClean }));
  if (follow.passes !== seen) {
    setSeen(follow.passes);
    if (follow.passes > seen) setTally((t) => addPass(t, follow.prev));
    // A step the player earned isn't the rules' pick any more.
    if (follow.sped) setAuto(false);
  }
  const best = Math.max(riff.speed, follow.speed);
  const prevSpeed = follow.sped ? follow.speed - RAMP.step : undefined;

  const bars = Math.max(1, Math.ceil(riff.slots / riff.bar));
  const span: [number, number] = bar === null ? [0, riff.slots] : [bar * riff.bar, Math.min(riff.slots, (bar + 1) * riff.bar)];
  const beat = beatIn(riff);
  const grain = grainOf(riff);
  const bpm = (p: number) => Math.round((riff.bpm * p) / 100 / beat);
  const live = input.status === 'live';
  // A note's place depends on the headphones' delay, so a new pair is measured before the first pass.
  const newPair = useNewPair();
  const [checking, setChecking] = useState(false);
  if (phase === 'running' && live && newPair && !checking) setChecking(true);
  const running = phase === 'running' && live && !checking;

  const counts = counting && run.count ? countInFor(riff.bar, beat) : 0;
  const slotSec = 6000 / (riff.bpm * follow.speed);
  const clock = useRiffClock(running, {
    slotSec,
    span,
    clickEvery: beat,
    bar: riff.bar,
    countIn: counts,
    click: pulse !== 'off', drums: pulse === 'drums',
    // An earned step speeds up the running line. Started over, the line would drop the rest of the bar and come in early.
    keepPhase: true,
  }, run.n);
  const play = usePlayback();

  // Resume, a mic that comes back and the two toggles also send the playhead back to the start. The pass in
  // hand starts over with it, and the clock's laps count from that pass.
  /** Where the playhead was, in slots since it started, when the mic last named a note. */
  const [namedAt, setNamedAt] = useState(0);
  useKeepAwake(phase !== 'done', `${phase} ${namedAt}`);
  const [soundRestarted, setSoundRestarted] = useState(false);
  const [began, setBegan] = useState({ start: 0, passes: 0 });
  if (clock && clock.start !== began.start) {
    setBegan({ start: clock.start, passes: follow.passes });
    setFollow(restartPass);
    setNamedAt(0);
  }

  const laps = { from: began.passes, span, slotSec, grain };
  // Right after a tempo change by hand or Again the reading is still the last run's: it can't judge the new pass.
  const reading = clock?.run === run.n && clock.start === began.start ? clock : null;
  const record = useRiffRecord(riff, { running, over: phase === 'done', run: run.n, follow, laps, pulse, countIn: counts });
  const heardTo = useHeardNotes(running && !!clock, (midi, _cents, at) => {
    // Where the playhead was when the note was played: it is named about 0.1 s later. Before the count-in ends, nothing counts.
    const slots = reading?.exact(at) ?? NaN;
    record(midi, slots);
    if (!(slots >= -0.5 * grain)) return;
    setNamedAt(slots);
    const { late } = hearAt(follow, midi, slots, laps);
    if (late !== undefined) setTally((t) => addOffset(t, late * slotSec * 1000));
    setFollow((f) => hearAt(f, midi, slots, laps).follow);
  });

  // The playhead passing a step nobody played marks it missed, so the follower keeps time with the clock,
  // but never before the sound it was played in has been listened to.
  const swept = reading ? sweep(follow, Math.min(reading.lap * (span[1] - span[0]) + reading.pos - span[0], reading.exact(heardTo())) - NAMING_SEC / slotSec, laps) : follow;
  if (swept !== follow) setFollow(swept);

  // Every finished pass is saved as it ends, so the reached tempo survives closing the tab mid-drill.
  const saved = useRef(follow.passes);
  useEffect(() => {
    const finished = follow.passes > saved.current;
    saved.current = follow.passes;
    // Again, a tempo step and a loop change count from 0 again: nothing was finished.
    if (!finished) return;
    const total = Object.keys(follow.prev).length || 1;
    const clean = Object.values(follow.prev).filter((m) => m === 'heard').length / total;
    savePlayed({ ...riff, speed: Math.max(riff.speed, follow.speed), clean });
  }, [follow, riff]);

  const restart = (f: Follow, count = true) => {
    play.stop();
    setFollow(f);
    setSeen(f.passes);
    setRun((r) => ({ n: r.n + 1, count }));
  };
  const hear = () => (play.at !== null || play.starting ? play.stop() : void play.start(riff, slotSec, bar === null ? undefined : span));
  const start = () => {
    play.stop();
    if (!live) void getPref('inputDeviceId').then((id) => lease.start(id), () => lease.start());
    setPhase('running');
  };
  const pause = () => setPhase((p) => (p === 'running' ? 'paused' : 'running'));
  const again = () => restart(startFollow(riff, follow.speed, bar === null ? undefined : span));
  const setSpeed = (by: number) => {
    setAuto(false);
    restart(startFollow(riff, clamp(follow.speed + by), bar === null ? undefined : span), phase !== 'running');
  };
  const loopTo = (b: number | null) => {
    setBar(b);
    restart(startFollow(riff, follow.speed, b === null ? undefined : [b * riff.bar, Math.min(riff.slots, (b + 1) * riff.bar)]));
  };
  const cycleLoop = () => loopTo(bar === null ? 0 : bar + 1 < bars ? bar + 1 : null);
  const leave = () => navigate(APP_PATHS.songs);
  const sum = summarise(tally, riff.notes.length);
  // Ending after a finished pass shows what the session added up to; before one there's nothing to show.
  const end = () => {
    if (tally.passes === 0) return leave();
    setPhase('done');
    const clean = sum.cleanPct / 100;
    savePlayed({ ...riff, speed: Math.max(riff.speed, follow.speed), clean, bestClean: Math.max(clean, before.best ?? 0) });
  };
  const fresh = (b: number | null) => {
    setTally(emptyTally());
    setBar(b);
    restart(startFollow(riff, follow.speed, b === null ? undefined : [b * riff.bar, Math.min(riff.slots, (b + 1) * riff.bar)]));
    setPhase('running');
  };
  const edit = () => navigate(riffEditPath(riff.id));

  useShortcuts(phase === 'done' ? { a: () => fresh(bar), Enter: leave, Escape: leave } : {
    Space: phase === 'idle' ? start : pause,
    a: again,
    ...(phase === 'idle' && { h: hear }),
    l: cycleLoop,
    m: stepPulse,
    '-': () => setSpeed(-RAMP.step),
    '+': () => setSpeed(RAMP.step),
    '=': () => setSpeed(RAMP.step),
    ArrowLeft: () => loopTo(Math.max(0, (bar ?? 1) - 1)),
    ArrowRight: () => loopTo(Math.min(bars - 1, (bar ?? -1) + 1)),
    e: edit,
    Escape: end,
  });

  // The staff's live marks: what the follower decided, the step in hand, and the newest mark pulsing once.
  const steps = follow.steps;
  // While the app plays it, the step it is on; practising, the one the player is on.
  const { at: hearing } = play;
  const on = hearing === null ? follow.at : Math.max(0, steps.findLastIndex((s) => s.t <= hearing));
  const nowStep = steps[on];
  const marks: Live = {};
  for (const [k, m] of Object.entries(follow.marks)) {
    const idx = Number(k);
    const n = riff.notes[idx];
    const was = follow.was[idx];
    marks[idx] = { st: m, ...(m === 'wrong' && n && was !== undefined ? { was: fretOn(n.s, was) ?? undefined } : {}) };
  }
  const lastDone = steps[follow.at - 1];
  for (const n of lastDone?.notes ?? []) { const m = marks[n.idx]; if (m) marks[n.idx] = { ...m, fresh: true }; }
  const free = unscored(riff);
  riff.notes.forEach((n, idx) => { if (free.has(n.t)) marks[idx] = { st: 'free' }; });
  if (phase !== 'idle') for (const n of nowStep?.notes ?? []) marks[n.idx] ??= { st: 'now' };

  /** The count-in beat being clicked, from 1. */
  const counted = counts > 0 && clock && clock.pos < 0 ? Math.max(1, counts - Math.ceil(-clock.pos / beat) + 1) : null;
  const countIn: 'off' | 'idle' | number = play.at !== null ? 'off' : phase === 'idle' ? 'idle' : counted ?? 'off';
  const now = play.at ?? (phase === 'idle' ? span[0] - 0.01 : clock?.pos ?? span[0] - 0.01);

  // A looped bar is drawn on its own when the whole riff is too long to read at once.
  const [room, lead] = desk ? [36 * grain, 8 * grain] : [12 * grain, 5 * grain];
  const alone = bar !== null && riff.slots > room;
  const [off, slots] = alone ? [span[0], span[1] - span[0]] : [0, riff.slots];
  const drawn = riff.notes.flatMap((n, i) => (n.t >= off && n.t < off + slots ? [{ note: { ...n, t: n.t - off }, mark: marks[i] }] : []));
  const pre = countIn === 'off' ? 0 : countInSlots({ notes: drawn.map((d) => d.note), bar: riff.bar, beat });
  const view: [number, number] | undefined = pre + slots <= room ? undefined : [phase === 'idle' && play.at === null ? 0 : Math.max(0, Math.floor(now - off) - lead), room];
  const staff = {
    notes: drawn.map((d) => d.note), live: Object.fromEntries(drawn.flatMap((d, i) => (d.mark ? [[i, d.mark]] : []))) as Live, slots, bar: riff.bar, beat, counts: countRow(riff).slice(off, off + slots),
    barFrom: off / riff.bar + 1, now: now - off, view, fade: !!view && (phase !== 'idle' || play.at !== null), playback: play.at !== null, loop: bar === null ? undefined : ([span[0] - off, span[1] - off] as [number, number]), countIn,
  };

  // The fretboard: the four frets the hand is over, the note in hand filled, the next two hollow.
  const hands = handAt(riff.notes);
  const lo = hands[nowStep?.notes[0]?.idx ?? 0] ?? 1;
  const pos: [number, number] = [lo, lo + 3];
  const fingered = (n: Note) => ({ ...n, finger: finger(n.f, hands[riff.notes.indexOf(n)] ?? lo) });
  const noteOf = (step?: { notes: readonly { idx: number }[] }) => (step?.notes[0] ? riff.notes[step.notes[0].idx] : undefined);
  const target = noteOf(nowStep);
  const upcoming = steps.slice(on + 1, on + 3).flatMap((s) => noteOf(s) ?? []).map(fingered);
  const wrongIdx = lastDone?.notes.find((n) => follow.marks[n.idx] === 'wrong')?.idx ?? nowStep?.notes.find((n) => follow.marks[n.idx] === 'wrong')?.idx;
  // Red from the slip itself: its step can be given up and the next one played in the same moment.
  const fx = follow.sped ? 'heard' : wrongIdx === undefined ? undefined : 'wrong';
  const wrongNote = wrongIdx === undefined ? undefined : riff.notes[wrongIdx];
  const wrongFret = wrongIdx === undefined || !wrongNote ? null : fretOn(wrongNote.s, follow.was[wrongIdx] ?? -1);
  const wrong = wrongNote && wrongFret !== null ? { played: { s: wrongNote.s, f: wrongFret }, right: wrongNote, finger: fingered(wrongNote).finger } : undefined;
  const board = (size: 'sm' | 'md' | 'lg') => (
    <Fretboard from={desk ? Math.max(0, lo - 3) : Math.max(0, lo - 2)} to={desk ? lo + 6 : lo + 5} pos={pos} size={size} fill={desk}
      now={target && fingered(target)} next={upcoming} wrong={wrong}
      twins={phase === 'idle' && target ? twins(target).filter((t) => t.f >= Math.max(0, lo - 2) && t.f <= lo + 6) : []} />
  );

  const played = reading ? reading.lap * (span[1] - span[0]) + reading.pos - span[0] : 0;
  const cue = {
    input, running: phase === 'running', count: { of: counts, at: counted },
    quiet: isQuiet(steps.map((s) => s.t - span[0]), span[1] - span[0], namedAt, played - NAMING_SEC / slotSec, slotSec), scored: steps.length > 0, stalled: clock?.stalled ? (soundRestarted ? 'again' as const : 'first' as const) : false as const,
  };
  const cueLine = <div className={hearing === null ? undefined : 'invisible'}><Cue {...cue} onRetry={start} onRestartSound={() => { setSoundRestarted(true); restartSound(); }} /></div>;

  const label = `Tab, ${riff.notes.length} notes over ${bars} bars: ${riff.notes.map((n) => pitch(n)).join(' ')}`;
  const sr = phase === 'running' && (!live || cue.stalled || cue.quiet) ? cueSentence(cue)
    : phase === 'idle' ? `${riff.name}. ${follow.speed} percent, ${bpm(follow.speed)} bpm${auto ? ', eased off from last time' : ''}. Press Start.`
    : follow.sped ? `Clean pass. Tempo up to ${follow.speed} percent, ${bpm(follow.speed)} bpm.`
    : bar !== null ? `Looping bar ${bar + 1}.` : '';

  const loopLabel = bar === null ? 'Loop' : `Bar ${bar + 1}`;
  const toggles = (
    <>
      {!desk && <Chip on={bar !== null} icon={<Repeat size={18} weight="bold" aria-hidden />} label={loopLabel} onClick={cycleLoop} />}
      <MetronomeToggle on={pulse !== 'off'} drums={pulse === 'drums'} beat={clock ? beatOf(clock.pos, { bar: riff.bar, beat }, counts, span[0]) : null} beats={beatsIn(riff.bar, beat)}
        big={desk} onClick={stepPulse} className="min-w-0 flex-auto justify-center" keyAtEdge={false} tight={!desk} />
      <Chip on={counting} icon={<span className="flex gap-0.5" aria-hidden>{[0, 1, 2, 3].map((i) => <span key={i} className="size-1.5 rounded-full bg-current" />)}</span>} label="Count-in" onClick={() => { setCounting((c) => !c); setRun((r) => ({ n: r.n + 1, count: true })); }} />
    </>
  );
  const againBtn = phase === 'idle' ? <HearIt play={play} onClick={hear} desk={desk} /> : <Again onClick={again} desk={desk} />;
  // Said before playing: a grey note that never turns green would read as a fault.
  const freeNote = free.size > 0 && phase === 'idle' && (
    <p className="flex items-center gap-2 text-footnote text-label2 sideways:col-span-2"><span className="size-3 shrink-0 rounded-full bg-cell2 shadow-[inset_0_0_0_1px_var(--sep)]" aria-hidden />Play the grey notes too. They aren’t scored: the mic hears one note at a time.</p>
  );
  if (phase === 'done') {
    return <RiffResult riff={riff} sum={sum} slipped={tally.slipped} speed={follow.speed} last={pctOf(before.last)} best={pctOf(before.best)} onAgain={() => fresh(bar)} onLoop={fresh} onDone={leave} />;
  }
  const sheet = checking && <HeadphoneSheet once onClose={() => setChecking(false)} />;
  const primary = <StartPause phase={phase} onClick={phase === 'idle' ? start : pause} desk={desk} />;
  const tempo = <TempoBlock pct={follow.speed} auto={auto} prev={prevSpeed} best={best} clean={follow.clean} bpm={bpm} big={desk} onStep={setSpeed} />;

  if (!desk) {
    const toggleRow = <div className={`flex ${narrow || sideways ? 'gap-1.5' : 'gap-2'}`}>{toggles}</div>;
    return (
      <Shell sr={sr}>
        <div className="flex items-center gap-3">
          <button onClick={end} className="press flex h-12 shrink-0 items-center gap-1.5 rounded-full bg-end-wash px-4 text-body font-semibold text-end-label"><X size={18} weight="bold" aria-hidden />End</button>
          <div className="min-w-0 flex-1"><h1 className="truncate text-body font-bold">{riff.name}</h1>{!sideways && <GuitarTag line />}</div>
          {sideways && <GuitarTag />}
          <button type="button" onClick={edit} aria-label="Edit tab" className="press grid size-11 shrink-0 place-items-center rounded-full text-label2"><PencilSimple size={20} weight="bold" aria-hidden /></button>
        </div>
        <div className="thin-scroll fade-bottom -mx-4 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4">
          <div className={`flex shrink-0 grow flex-col justify-evenly py-2 sideways:grid sideways:pt-1 sideways:pb-0 sideways:grid-cols-2 sideways:content-evenly sideways:items-center sideways:gap-y-1 ${low ? 'gap-2' : 'gap-3'}`}>
            <div className={`fx-card rounded-panel bg-cell px-3 pb-1 sideways:pt-1 ${low ? 'pt-2' : 'pt-3'}`} data-fx={fx}>
              <TabStaff {...staff} size="sm" label={label} />
              {cueLine}
            </div>
            <div className="rounded-panel bg-cell px-3 pt-2 sideways:pt-0">{board('sm')}</div>
            {tempo}
            {freeNote}
            {!sideways && toggleRow}
          </div>
        </div>
        <Foot above={sideways && toggleRow}>
          <div><HearProblem play={play} desk={desk} /><div className="mt-1 flex gap-2.5 sideways:mt-0">{primary}{againBtn}</div></div>
        </Foot>
        {sheet}
      </Shell>
    );
  }

  const size = tall ? 'lg' : 'md';
  return (
    <Shell sr={sr}>
      <header className="flex items-center gap-4 pt-6">
        <h1 className="min-w-0 truncate text-title2 font-bold">{riff.name}</h1>
        <div className="num flex shrink-0 gap-1.5 text-footnote font-semibold">
          {[`${bars} ${bars === 1 ? 'bar' : 'bars'}`, `${beatsPerMinute(riff)} bpm`].map((m) => <span key={m} className="rounded-full bg-cell2 px-2.5 py-1">{m}</span>)}
        </div>
        <GuitarTag />
        <span className="flex-1" />
        <button type="button" onClick={edit} className="press hover-fill flex h-11 items-center gap-2 rounded-full px-3 text-callout font-semibold text-tint-text"><PencilSimple size={18} weight="bold" aria-hidden />Edit tab<Kbd>E</Kbd></button>
      </header>
      <div className="mx-auto mt-4 flex w-full min-h-0 max-w-440 flex-1 flex-col gap-4">
        <section className={`fx-card rounded-panel bg-cell ${size === 'lg' ? 'px-8 pb-3 pt-6' : 'px-6 pb-2 pt-4'}`} data-fx={fx} aria-label="Tab">
          <div className="relative">
            <TabStaff {...staff} size={size} label={label} />
          </div>
          {cueLine}
        </section>
        <div className="flex min-h-0 flex-1 gap-4">
          <section className="flex min-w-0 flex-1 flex-col rounded-panel bg-cell px-6 py-3" aria-label={`Fretboard, position ${lo}`}>{board(size)}</section>
          <aside className="thin-scroll flex w-90 shrink-0 flex-col gap-3 overflow-y-auto rounded-panel bg-cell px-5 py-4" aria-label="Tempo, loop and this pass">
            {tempo}
            <div className="flex items-center justify-between text-footnote text-label2"><span className="flex items-center gap-1.5"><Kbd>−</Kbd>{RAMP.start}%</span><span className="flex items-center gap-1.5">{RAMP.max}%<Kbd>+</Kbd></span></div>
            {bars > 1 && (
              <div className="flex items-center gap-2 border-t border-sep pt-3">
                <Repeat size={18} weight="bold" className={bar !== null ? 'text-tint-text' : 'text-label2'} aria-hidden />
                <span className={`flex-1 text-callout font-semibold ${bar !== null ? '' : 'text-label2'}`}>{bar === null ? 'Whole riff' : `Loop bar ${bar + 1}`}</span>
                <button aria-label="Loop the previous bar" disabled={bar === 0} onClick={() => loopTo(Math.max(0, (bar ?? 1) - 1))} className="press grid size-11 place-items-center rounded-full bg-cell2 disabled:text-label3"><CaretLeft size={18} weight="bold" /></button>
                <button aria-label="Loop the next bar" disabled={bar === bars - 1} onClick={() => loopTo(Math.min(bars - 1, (bar ?? -1) + 1))} className="press grid size-11 place-items-center rounded-full bg-cell2 disabled:text-label3"><CaretRight size={18} weight="bold" /></button>
                <Kbd>←</Kbd><Kbd>→</Kbd>
              </div>
            )}
            <span className="flex-1" />
            {freeNote}
            {phase !== 'idle' && <Stats follow={follow} />}
          </aside>
        </div>
      </div>
      <HearProblem play={play} desk={desk} />
      <div className="@container mx-auto mt-4 w-full max-w-440"><div className="flex items-center gap-3">
        <div className="flex w-48 shrink-0 @5xl:w-60">{primary}</div>
        <div className="flex w-44 shrink-0 @5xl:w-50">{againBtn}</div>
        <div className="flex min-w-0 flex-1 gap-2">{toggles}</div>
        <div className="flex w-36 shrink-0 @5xl:w-45">
          <Button kind="end" className="flex-1 shadow-[inset_0_0_0_1.5px_var(--end-edge)]" onClick={end}><X size={22} weight="bold" aria-hidden />End<Kbd>Esc</Kbd></Button>
        </div>
      </div></div>
      {sheet}
    </Shell>
  );
}

const pctOf = (share?: number) => (share === undefined ? undefined : Math.round(share * 100));
