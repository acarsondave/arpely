import { useEffect, useRef, useState } from 'react';
import { Check, Lock } from '../ui/icons';
import { useDrillRecord } from '../audio/drillRecord';
import { useHeardNotes } from '../audio/notes';
import { useShortcuts } from '../app/shortcuts';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { SrLive } from '../ui/feedback';
import { useDesktop, useDeskStep, useNarrowPhone } from '../ui/media';
import { useStopwatch } from './clock';
import { BestTrack, Count, DrillMeter, Verdict } from './drill';
import { climb, median, neckWindow, nextPrompt, noteName, openMidi, RUNGS, STRINGS, stringName, CLEAR_PIPS, type Climb, type Ladder as Standing, type Prompt, type Rung } from '../drills/finderQuiz';
import type { SessionBar } from './coachBar';
import { DrillActs } from './drillFoot';
import { DeskDrill, mmss, Page, ResultTop, RunLog, SideCard, Top, type LogRow } from './frame';
import { AUTO_NEXT, Result, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';

const TITLE = 'Note finder';
export const FINDER_UNIT = 'found';
/** How long a verdict stays before the next note: a find is a glance, a miss needs reading. */
const FOUND_HOLD_MS = 700;
const MISS_HOLD_MS = 1600;
/** Frets a phone draws at once: a fret stays a fingertip wide down to 320px. */
const PHONE_FRETS = 6;
/** Under 360 wide, five frets keep each tap target at least 44px. */
const NARROW_FRETS = 5;
/** Fret numbers the neck's inlays sit on. */
const INLAYS = new Set([3, 5, 7, 9, 12]);

/** Three clean runs clear a rung (three pips); one poor run takes a pip back and shows dashed. */
function Pips({ n, lost, fresh }: { n: number; lost?: boolean; fresh?: boolean }) {
  return (
    <span className="flex items-center gap-1" role="img" aria-label={`${n} of ${CLEAR_PIPS} clean runs`}>
      {Array.from({ length: CLEAR_PIPS }, (_, i) => (
        <span key={i} className={`size-2.5 rounded-full ${i < n ? 'bg-tint' : lost && i === n ? 'border-2 border-dashed border-bad' : 'border-[1.5px] border-label3-graphic'} ${fresh && !lost && i === n - 1 ? 'fx-pop' : ''}`} />
      ))}
    </span>
  );
}

/** The rungs, lowest at the bottom. Compact: the rung in hand with one either side. */
export function RungLadder({ at, pips, lost, cleared, fresh }: { at: number; pips: number; lost?: boolean; cleared?: boolean; fresh?: boolean }) {
  const base = Math.max(0, at - 1);
  return (
    <ol className="flex w-full flex-col-reverse gap-1.5" aria-label="Rungs">
      {RUNGS.slice(base, at + 2).map((r, j) => {
        const i = base + j;
        const done = i < at || (cleared && i === at);
        const now = i === at;
        const next = cleared && i === at + 1;
        const locked = i > at + (cleared ? 1 : 0);
        return (
          <li key={r.label} aria-current={now ? 'step' : undefined} className={`flex min-h-12 items-center gap-3 rounded-xl px-3.5 ${now && !cleared ? 'df-next bg-cell' : next ? 'fx-pop bg-tint/12 shadow-[inset_0_0_0_2px_var(--tint)]' : 'bg-cell'}`}>
            <span className={`grid size-7 shrink-0 place-items-center rounded-full ${done ? 'bg-ok/15 text-ok' : locked ? 'text-label3' : 'num bg-cell2 text-footnote font-bold'}`}>
              {done ? <Check size={15} weight="bold" aria-label="Cleared" /> : locked ? <Lock size={15} weight="bold" aria-label="Locked" /> : i + 1}
            </span>
            <span className={`min-w-0 flex-1 truncate text-callout ${locked ? 'text-label3' : now || next ? 'font-semibold' : 'text-label2'}`}>{r.label}</span>
            {now && !cleared && <Pips n={pips} lost={lost} fresh={fresh} />}
          </li>
        );
      })}
    </ol>
  );
}

/** What the neck shows on the asked string: the player's note (ok or bad) and the answer outlined. */
type Marks = { dot?: number; tone?: 'ok' | 'bad'; lit?: number };

/**
 * The neck over a window of frets, the asked string bright and the rest faint. With `onTap` the asked
 * string's frets become targets (the mic is off).
 */
function Neck({ string, from, to, marks, big, onTap }: { string: number; from: number; to: number; marks: Marks; big: boolean; onTap?: (fret: number) => void }) {
  const frets = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const cols = { gridTemplateColumns: `repeat(${frets.length}, minmax(0,1fr))` };
  const dotSize = big ? 'size-10' : 'size-9';
  return (
    // Tap mode is a set of buttons, so it can't be an img: an img's children are hidden from assistive tech.
    <div className={`relative rounded-panel bg-cell ${big ? 'px-6 py-5' : 'px-3 py-3 flat-phone:py-1.5'}`} role={onTap ? 'group' : 'img'} aria-label={onTap ? `${stringName(string)} string, frets ${from} to ${to}` : `Neck, frets ${from} to ${to}`}>
      <div className="flex flex-col">
        {STRINGS.map((s, i) => {
          const on = i === string;
          return (
            <div key={i} className={`relative flex items-center ${on ? (onTap ? 'h-14' : big ? 'h-12' : 'h-10') : big ? 'h-7' : 'h-5 flat-phone:h-4'}`}>
              <span className={`w-6 shrink-0 text-center text-footnote font-bold ${on ? 'text-label' : 'text-label3'}`} aria-hidden>
                {s.name}
              </span>
              <div className="relative grid h-full flex-1" style={cols}>
                <span className={`absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full ${on ? 'h-[3px] bg-label' : 'h-px bg-label3'}`} aria-hidden />
                {frets.map((f) => {
                  const isDot = on && marks.dot === f;
                  const isLit = on && marks.lit === f && !(isDot && marks.tone === 'ok');
                  const name = noteName(s.midi + f);
                  // The answer outlined and the player's wrong note can share a fret only when they're the same note, which is a find.
                  const mark = (isDot || isLit) && (
                    <span key={isLit ? 'lit' : 'dot'} className={`relative grid ${dotSize} place-items-center rounded-full text-footnote font-bold ${isLit ? 'b1-lit bg-cell text-tint-text shadow-[inset_0_0_0_2.5px_var(--tint)]' : marks.tone === 'ok' ? 'fx-pop bg-ok text-canvas' : 'bg-bad text-on-tint'}`}>
                      {name}
                    </span>
                  );
                  const edge = f > 0 ? 'border-l-2 border-label3-graphic' : '';
                  return on && onTap ? (
                    <button key={f} type="button" aria-label={`Fret ${f}, ${stringName(i)} string`} onClick={() => onTap(f)} className={`press relative z-10 grid place-items-center ${edge}`}>
                      {mark || <span className={`${dotSize} rounded-full bg-cell2/80`} aria-hidden />}
                    </button>
                  ) : (
                    <span key={f} className={`relative grid place-items-center ${edge}`}>
                      {mark}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1 ml-6 grid text-center text-footnote text-label3" style={cols} aria-hidden>
        {frets.map((f) => (
          <span key={f} className={INLAYS.has(f) ? 'font-bold text-label2' : ''}>
            {f}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The note on screen: open, found, a wrong note, or left past the rung's pace (the answer shown). */
type State = { p: Prompt; status: 'ask' | 'found' | 'wrong' | 'reveal'; heard?: number; beat: number };

type FinderProps = {
  task: Task;
  coached: boolean;
  /** The gate handed over a live mic: notes are played. Otherwise the asked string's frets are tapped. */
  byEar: boolean;
  ladder: Standing;
  /** The run's effect on the ladder, to keep. */
  onClimb: (ladder: Standing) => void;
  nextLabel?: string | null;
  session?: SessionBar;
  last?: number;
  best?: number;
  onSettle: (outcome: Outcome, seconds: number, score?: { value: number; unit: string; best: boolean }) => void;
  onNext: () => void;
  onSkipNext: () => void;
  onEnd: () => void;
  note?: string | null;
};

type Phase = 'running' | 'paused';

/** Note finder: "C on the A string", found by playing it (or tapping it), on the rung the player stands on. */
export function NoteFinder({ task, coached, byEar, ladder, onClimb, nextLabel, session, last, best, onSettle, onNext, onSkipNext, onEnd, note }: FinderProps) {
  const desk = useDesktop();
  const narrow = useNarrowPhone();
  const wide = useDeskStep() >= 2;
  const total = task.seconds;
  const [held, setPhase] = useState<Phase>('running');
  const [played, reset] = useStopwatch(held === 'running', total);
  const left = Math.max(0, total - played);
  const over = played >= total;
  const running = held === 'running' && !over;
  // The rung is fixed for the run: a clear lands on the result, not mid-run.
  const [standing, setStanding] = useState(ladder);
  const rung = (RUNGS[standing.at] ?? RUNGS[0]) as (typeof RUNGS)[number];

  const [state, setState] = useState<State>(() => ({ p: nextPrompt(rung, null), status: 'ask', beat: 0 }));
  const [found, setFound] = useState(0);
  const [times, setTimes] = useState<number[]>([]);
  const [log, setLog] = useState<LogRow[]>([]);
  
  // Time on the open note, paused time left out: what the find took and when the answer shows.
  const spent = useRef(0);
  const since = useRef(0);
  const live = running && state.status === 'ask';
  const key = `${task.id}|finder`;
  const [take, setTake] = useState(0);
  const record = useDrillRecord(key, take, over);
  useEffect(() => {
    if (running) record.start(() => ({ kind: 'finder', targets: [], pool: [], capo: null, settings: { byEar, rung: standing.at, budgetMs: rung.budgetMs } }), { key, epoch: take });
  }, [running, record, key, take, byEar, standing.at, rung.budgetMs]);
  useEffect(() => {
    if (running) record.log?.mark(state.status, state.status === 'ask' ? `${noteName(state.p.midi)} ${state.p.midi}` : state.heard);
  }, [running, record, state]);
  useEffect(() => {
    if (!live) return;
    since.current = performance.now();
    return () => {
      spent.current += performance.now() - since.current;
    };
  }, [live]);
  const elapsed = () => spent.current + (live ? performance.now() - since.current : 0);

  // `from` is the rung to draw on: Again's climb hasn't re-rendered `rung` yet.
  const next = (from: Rung = rung) => {
    spent.current = 0;
    setState((s) => ({ p: nextPrompt(from, s.p), status: 'ask', beat: s.beat + 1 }));
  };

  // An open note runs to the rung's pace, then its answer shows; a shown verdict holds, then the next note.
  useEffect(() => {
    if (!running) return;
    if (state.status === 'ask') {
      const id = setTimeout(() => setState((s) => ({ ...s, status: 'reveal' })), Math.max(0, rung.budgetMs - spent.current));
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => next(), state.status === 'found' ? FOUND_HOLD_MS : MISS_HOLD_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, state.status, state.beat]);

  // Two notes heard before a re-render would both pass `live`: one answer per note asked.
  const answered = useRef(-1);
  const answer = (midi: number) => {
    if (!live || answered.current === state.beat) return;
    answered.current = state.beat;
    const ok = midi === state.p.midi;
    setLog((l) => [{ left, chord: noteName(midi), ok }, ...l]);
    if (ok) {
      setFound((n) => n + 1);
      setTimes((t) => [...t, elapsed()]);
    }
    setState((s) => ({ ...s, status: ok ? 'found' : 'wrong', heard: midi }));
  };
  useHeardNotes(byEar && live, answer);

  // The run's step on the ladder, fixed once it ends (found and times stop with the clock).
  const climbed: Climb | null = over ? climb(standing, { found, seconds: total, medianMs: median(times) }) : null;
  const result = found === 0 ? 'zero' : best === undefined ? 'first' : found > best ? 'best' : 'normal';
  useOnEnd(over, () => {
    if (climbed && climbed.ladder !== standing) onClimb(climbed.ladder);
    onSettle('done', total, result === 'zero' ? undefined : { value: found, unit: FINDER_UNIT, best: result === 'best' });
  });

  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  const pause = () => setPhase((p) => (p === 'running' ? 'paused' : 'running'));
  const again = () => {
    // Again climbs on from where the last run left the ladder.
    const from = climbed ? climbed.ladder : standing;
    setStanding(from);
    reset();
    setTake((n) => n + 1);
    setFound(0);
    setTimes([]);
    setLog([]);
    restartAuto();
    setPhase('running');
    next(RUNGS[from.at] ?? RUNGS[0]);
  };
  const skip = coached ? { s: onSkipNext } : {};
  useShortcuts(over ? { a: again, Enter: onNext, Escape: session?.exit ?? onEnd, ...skip } : { Space: pause, Escape: onEnd, ...skip }, { modal: false });

  if (over) {
    const c: Climb = climbed ?? { ladder: standing, step: 'none' };
    const after = c.ladder;
    const sr =
      result === 'zero'
        ? 'Nothing played.'
        : `${found} found.${result === 'best' ? ' New best.' : ''} ${
            c.step === 'cleared' ? `Rung ${standing.at + 1} cleared, rung ${after.at + 1} open.` : c.step === 'lost' ? 'A poor run: one clean run taken back.' : `${after.pips} of ${CLEAR_PIPS} clean runs on this rung.`
          }`;
    const extra = <RungLadder at={standing.at} pips={c.step === 'cleared' ? CLEAR_PIPS : after.pips} lost={c.step === 'lost'} cleared={c.step === 'cleared'} fresh={c.step === 'pip'} />;
    return (
      <Page>
        {session ? session.top : <ResultTop title={TITLE} onClose={onEnd} />}
        <Result kind={result} value={found} unit={FINDER_UNIT} last={last} best={best} sr={sr} zeroLine="No notes played" extra={result === 'zero' ? undefined : extra} />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} />}
      </Page>
    );
  }

  const { p, status, heard, beat } = state;
  const fx = status === 'found' ? 'heard' : status === 'wrong' ? 'wrong' : 'listening';
  const paused = held === 'paused';
  const name = noteName(p.midi);
  const where = `${stringName(p.string)} string`;
  // Where a wrong note sits on the asked string, if it is in view; else only the verdict chip names it.
  const span = neckWindow(rung);
  const view = desk ? span : phoneWindow(span, p.fret, narrow ? NARROW_FRETS : PHONE_FRETS);
  const wrongFret = heard !== undefined ? heard - openMidi(p.string) : -1;
  const marks: Marks =
    status === 'found' ? { dot: p.fret, tone: 'ok' } : status === 'wrong' ? { dot: wrongFret >= view.from && wrongFret <= view.to ? wrongFret : undefined, tone: 'bad', lit: p.fret } : status === 'reveal' ? { lit: p.fret } : {};
  const heardAs = heard !== undefined ? noteName(heard) : undefined;
  const sr = paused ? 'Paused.' : status === 'found' ? `Heard ${name}. ${found} found.` : status === 'wrong' ? `Heard ${heardAs}, not ${name}.` : status === 'reveal' ? `${name} is fret ${p.fret}.` : `Find ${name} on the ${where}.`;
  const tap = byEar ? undefined : (f: number) => answer(openMidi(p.string) + f);
  const neck = <Neck string={p.string} from={view.from} to={view.to} marks={marks} big={desk} onTap={tap} />;
  const read = (width: number) => (
    <div className="flex flex-col items-end" style={{ width }}>
      <Count value={found} />
      <div className="mt-3 w-full">
        <BestTrack value={found} last={last} best={best} big={desk} newBest={best !== undefined && found > best} />
      </div>
    </div>
  );
  const chip = (big: boolean) => (
    <span className={`inline-flex items-center rounded-full bg-cell2 font-semibold whitespace-nowrap ${big ? 'h-10 px-4 text-callout' : 'h-9 px-3 text-subhead'}`} role="img" aria-label={`on the ${where}`}>
      {stringName(p.string)} string
    </span>
  );
  const actions = (
    <DrillActs paused={paused} coached={coached} onPause={pause} onAgain={again} onSkip={onSkipNext} onEnd={onEnd} />
  );

  if (desk) {
    return (
      <Page>
        <SrLive>{sr}</SrLive>
        <Top title={TITLE} clock={mmss(left)} clockLabel={`${left} seconds left`} capo rail={session?.rail(total ? played / total : 0)} />
        <DeskDrill
          label={`Find ${name} on the ${where}`}
          log={wide && <RunLog rows={log} />}
          stage={
            <>
              <div className="flex items-center gap-6">
                <span key={`g${beat}`} className="fx-target leading-none font-bold" data-fx={fx === 'wrong' ? undefined : fx} role="img" aria-label={`Find ${name}`} style={{ fontSize: 'clamp(150px, min(14vw, 28vh), 300px)', lineHeight: 0.82 }}>
                  {name}
                </span>
                <span className="flex flex-col items-start gap-3">
                  {chip(true)}
                  <span className="flex h-16 items-center">
                    <Verdict fx={fx} beat={beat} big heardAs={heardAs} />
                  </span>
                </span>
              </div>
              <div className="fx-card w-full max-w-(--finder-neck-desk) rounded-panel" data-fx={fx}>
                {neck}
              </div>
            </>
          }
          side={
            <>
              <SideCard className="flex flex-1 flex-col justify-end [&>div]:w-full!">{read(240)}</SideCard>
              {byEar && (
                <SideCard label="Input level">
                  <DrillMeter fx={fx} big />
                </SideCard>
              )}
            </>
          }
        />
        {actions}
      </Page>
    );
  }

  return (
    <Page>
      <SrLive>{sr}</SrLive>
      <Top title={TITLE} clock={mmss(left)} clockLabel={`${left} seconds left`} capo end={{ label: 'End', onClick: onEnd }} rail={session?.rail(total ? played / total : 0)} />
      <div className="flex min-h-0 flex-1 flex-col justify-evenly gap-4 py-2 sideways:grid sideways:grid-cols-2 sideways:content-center sideways:items-center sideways:gap-x-6">
        <div>
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span key={`g${beat}`} className="fx-target glyph-song tiny-phone:[--glyph-song:var(--glyph-song-tiny)]" data-fx={fx === 'wrong' ? undefined : fx} role="img" aria-label={`Find ${name}`}>
                {name}
              </span>
              <span className="flex flex-col items-start gap-1">
                {chip(false)}
                <Verdict fx={fx} beat={beat} heardAs={heardAs} />
              </span>
            </div>
            <div className="pb-1">{read(120)}</div>
          </div>
          {byEar && (
            <div className="mt-4 h-6">
              <DrillMeter fx={fx} />
            </div>
          )}
        </div>
        <div className="fx-card rounded-panel" data-fx={fx}>
          {neck}
        </div>
      </div>
      {actions}
    </Page>
  );
}

/** A phone's six (five when narrow) frets out of the rung's window, holding the asked fret off the edges where it can. */
function phoneWindow(span: { from: number; to: number }, fret: number, count: number) {
  if (span.to - span.from < count) return span;
  const from = Math.min(Math.max(span.from, fret - 2), span.to - count + 1);
  return { from, to: from + count - 1 };
}
