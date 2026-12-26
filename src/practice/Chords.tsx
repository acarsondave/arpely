import { useState } from 'react';
import { ArrowRight } from '../ui/icons';
import { micSentence } from '../app/mic';
import { useShortcuts } from '../app/shortcuts';
import { matching } from '../app/matching';
import { useGuitarPitch } from '../app/guitarPitch';
import { useInputState } from '../audio/browser';
import { useChordDrill, type ChordDrillView } from '../audio/chordDrill';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { packReps, repSentence, splitReps, unitWord, type RunGrades } from '../store/reps';
import { Chord, hasChord } from '../ui/Chord';
import { useDeskStep, useDesktop, useLowPhone, useShortPhone } from '../ui/media';
import { MetronomeControl, useDrillTempo } from './metronome';
import { Blocks, PerShape, RingPath } from './chordRows';
import { useStopwatch } from './clock';
import { DrillBody } from './drill';
import type { SessionBar } from './coachBar';
import { DrillActs, Foot } from './drillFoot';
import { mmss, Page, ResultTop, RunLog, SideNext, Top } from './frame';
import { StatusLine } from './StatusLine';
import { AUTO_NEXT, Result, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';

type Kind = 'changes' | 'rotation' | 'trainer';
/** A first tempo slow enough to change shape on the bar at: the rules in tempo.ts move it from there. */
const START_BPM = 60;
const KINDS: ReadonlySet<Task['drill']> = new Set<Kind>(['changes', 'rotation', 'trainer']);

/**
 * Whether a task can be counted by ear: a chord drill whose chords are all drawable and listenable. A
 * changes pair or a rotation needs two different chords to move between; the trainer needs one shape.
 */
export function countsByEar(task: Task): boolean {
  const chords = task.chords ?? [];
  if (!KINDS.has(task.drill) || !chords.every(hasChord)) return false;
  const distinct = new Set(chords).size === chords.length;
  return task.drill === 'trainer' ? chords.length > 0 && distinct : chords.length >= 2 && distinct;
}

/** What the count is in: changes a minute for a one-minute run, else changes; clean shapes for the trainer. */
export function unitOf(task: Task): string {
  if (task.drill === 'trainer') return 'clean';
  return task.seconds === 60 ? '/min' : 'changes';
}

/** Said the way a person would: "A minor", not "Am". */
const spoken = (c: string) => (c.endsWith('m') ? `${c.slice(0, -1)} minor` : c);

/** What the live region says while the drill is listening: the verdict, a close strum's fix, or what it waits for. */
function liveSentence(view: ChordDrillView, count: number, noun: string, fixSay: string | undefined): string {
  if (view.quiet) return 'Can’t hear you.';
  if (view.tip?.kind === 'almost') return `Almost. ${fixSay}`;
  if (view.fx === 'heard') return `Heard ${spoken(view.shown)}. ${count} ${noun}.${fixSay ? ` ${fixSay}` : ''}`;
  if (view.fx === 'wrong') return `Heard ${spoken(view.heardAs ?? '')}, not ${spoken(view.shown)}.`;
  return view.stalled ? 'Still listening.' : `Listening for ${spoken(view.shown)}.`;
}

/** Pair chips: "G ⇄ C" drawn, not written. */
function Pair({ a, b }: { a: string; b: string }) {
  const chip = 'grid h-11 min-w-11 place-items-center rounded-xl bg-cell px-3 shadow-[inset_0_0_0_1px_var(--sep)]';
  return (
    <span className="inline-flex items-center gap-2 text-title3 font-bold" role="img" aria-label={`${a} to ${b}`}>
      <span className={chip}>{a}</span>
      <span className="text-label3" aria-hidden>
        ⇄
      </span>
      <span className={chip}>{b}</span>
    </span>
  );
}

export type ChordDrillProps = {
  task: Task;
  coached: boolean;
  nextLabel?: string | null;
  session?: SessionBar;
  /** This task's previous result and its best, in this drill's unit. */
  last?: number;
  best?: number;
  /** `score` is set only for a run the mic heard well enough to keep. */
  onSettle: (outcome: Outcome, seconds: number, score?: { value: number; unit: string; best: boolean } & RunGrades) => void;
  onNext: () => void;
  onSkipNext: () => void;
  onEnd: () => void;
  note?: string | null;
};

type Phase = 'running' | 'paused' | 'ended';

/**
 * A chord drill counted by ear: One Minute Changes (a pair), Chord rotation (a ring in order) and the
 * Chord trainer (clean strums of each shape in turn, the block split evenly between them).
 */
export function ChordDrill({ task, coached, nextLabel, session, last, best, onSettle, onNext, onSkipNext, onEnd, note }: ChordDrillProps) {
  const desk = useDesktop();
  const short = useLowPhone();
  // No row to spare for the status line: it takes the input meter's place while it has something to say.
  const shortPhone = useShortPhone() && !desk;
  // The session log column needs the room of a wide window (1440 up).
  const wide = useDeskStep() >= 2;
  const pitch = useGuitarPitch();
  const match = matching.use();
  const mic = useInputState();
  const ring = task.chords ?? [];
  const kind = task.drill as Kind;
  const mode = kind === 'trainer' ? 'clean' : 'changes';
  const unit = unitOf(task);

  const [held, setPhase] = useState<Phase>('running');
  const [epoch, setEpoch] = useState(0);
  const total = task.seconds;
  const [played, reset] = useStopwatch(held === 'running', total);
  const left = Math.max(0, total - played);
  const phase: Phase = held === 'running' && played >= total ? 'ended' : held;
  const micLive = mic.status === 'live';
  const step = mode === 'clean' ? Math.min(ring.length - 1, Math.floor((played * ring.length) / total)) : 0;
  const view = useChordDrill(ring, { pitch, mode, matching: match, running: phase === 'running' && micLive, epoch, step, over: phase === 'ended' });
  // Each drill and chord set keeps its own tempo: a G to C change runs at its own pace, not at D to A's.
  const tempo = useDrillTempo(`${kind}:${ring.join('-')}`, START_BPM);

  // A run the mic stopped hearing part-way, or that was mostly silence, is shown but not kept: the best stays honest.
  const [dropped, setDropped] = useState(false);
  if (phase === 'running' && !micLive && !dropped) setDropped(true);
  const withheld = dropped || (played > 0 && view.quietMs >= (played * 1000) / 2);
  const count = view.count;
  const packed = packReps(view.grades);
  const reps = withheld ? undefined : splitReps(packed);
  const result = withheld ? 'withheld' : count === 0 ? 'zero' : best === undefined ? 'first' : count > best ? 'best' : 'normal';

  const over = phase === 'ended';
  useOnEnd(over, () => {
    const kept = result !== 'withheld' && result !== 'zero';
    onSettle(withheld ? 'uncounted' : 'done', total, kept ? { value: count, unit, best: result === 'best', reps: packed, matching: match } : undefined);
    tempo.settle(withheld ? undefined : count);
  });

  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);

  const pause = () => setPhase((p) => (p === 'running' ? 'paused' : p === 'paused' ? 'running' : p));
  const again = () => {
    reset();
    setEpoch((e) => e + 1);
    setDropped(false);
    restartAuto();
    setPhase('running');
  };
  // The solo result (a coached run past its last task shows it too) leads with Again when the run wasn't kept.
  const retry = withheld && !(coached && nextLabel !== undefined);
  useShortcuts(over ? { ...(retry ? { a: again, Enter: again, d: onNext } : { a: again, Enter: onNext }), Escape: session?.exit ?? onEnd, ...(coached ? { s: onSkipNext } : {}) } : { Space: pause, a: again, ...(micLive ? { m: tempo.toggle } : {}), Escape: onEnd, ...(coached ? { s: onSkipNext } : {}) }, { modal: false });

  const noun = `${mode === 'clean' ? 'rep' : 'change'}${count === 1 ? '' : 's'}`;
  const tally = ring.map((c) => view.log.filter((r) => r.ok && r.chord === c).length);

  if (over) {
    const sr = withheld ? `${count} ${noun}, not counted.` : result === 'zero' ? `No ${mode === 'clean' ? 'shapes' : 'changes'} heard.` : result === 'best' ? `${count} ${unit === '/min' ? 'changes a minute' : noun}. New best, up from ${best}.` : `${count} ${unit === '/min' ? 'changes a minute' : noun}.`;
    const split = reps && ` ${repSentence(reps).replace(/^a/, 'A')}.`;
    const context = kind === 'rotation' ? <RingPath ring={ring} now={-1} /> : kind === 'changes' ? <Pair a={ring[0] ?? ''} b={ring[1] ?? ''} /> : undefined;
    const extra =
      kind === 'trainer' && !withheld && result !== 'zero' ? (
        <PerShape shapes={ring} tally={tally} />
      ) : undefined;
    return (
      <Page>
        {session ? session.top : <ResultTop title={task.title} onClose={onEnd} />}
        <Result kind={result} value={count} unit={unit === 'changes' ? undefined : unitWord(unit, packed)} reps={reps} last={last} best={best} sr={`${sr}${split ?? ''}`} zeroLine={mode === 'clean' ? 'No shapes heard' : 'No changes heard'} context={context} extra={extra} />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} retry={retry} />}
      </Page>
    );
  }

  const n = ring.length;
  // While a change is confirmed the card stays on the chord just heard, matching the letter; the next one is beside it.
  const at = mode === 'changes' && view.fx === 'heard' ? (view.next + n - 1) % n : view.next;
  const [asked = '', then = ''] = [ring[at], ring[(at + 1) % n]];
  const paused = phase === 'paused';
  const fixSay = view.tip && `${view.tip.fix === 'mute' ? 'Mute' : 'Check'} the ${view.tip.strings.join(' and ')} string${view.tip.strings.length > 1 ? 's' : ''}.`;
  const sr = !micLive ? micSentence(mic) : paused ? 'Paused.' : liveSentence(view, count, noun, fixSay);
  // What the mic isn't giving the drill, said where the verdict would be. The live region already speaks it.
  // Short enough for one line at 320 px; the live region says the whole sentence. A one-letter string name
  // says "string", so "mute A" can't be read as the chord A.
  const fixShort = view.tip && `${view.tip.fix} ${view.tip.strings.join(' and ')}${view.tip.strings.some((s) => s.length > 1) ? '' : view.tip.strings.length > 1 ? ' strings' : ' string'}`;
  const status = !micLive ? micSentence(mic) : view.quiet ? 'Can’t hear you' : view.tip ? `${view.tip.kind === 'almost' ? 'Almost' : 'Got it'} · ${fixShort}` : null;
  // A wrong strum draws what was played over the asked shape; a tip marks its strings only while it's about that shape.
  const flag = view.tip && view.tip.chord === asked ? { strings: view.tip.at, fix: view.tip.fix } : undefined;
  const card = (
    // On desktop the stage carries the verdict ring (DrillBody gives Stage the fx), so the card stays plain there.
    <div className={`flex items-center justify-center rounded-panel bg-cell ${desk ? 'gap-[clamp(--spacing(4),2vw,--spacing(10))]' : `fx-card gap-4 ${shortPhone ? 'p-2' : short ? 'p-3' : 'p-4'}`}`} data-fx={desk ? undefined : view.fx}>
      {mode === 'clean' ? (
        <div data-fx={view.fx} className={desk ? 'w-(--trainer-shape-desk)' : 'w-(--trainer-shape)'}>
          <Chord name={asked} fit played={view.fx === 'wrong' ? view.heardAs : undefined} flag={flag} />
        </div>
      ) : (
        <div data-fx={view.fx}>
          <Chord name={asked} width={wide ? 200 : desk ? 168 : shortPhone ? 72 : short ? 84 : 132} played={view.fx === 'wrong' ? view.heardAs : undefined} flag={flag} />
        </div>
      )}
      {mode === 'changes' && (
        <>
          <ArrowRight size={22} weight="bold" className="text-label3" aria-hidden />
          <div className="flex flex-col items-center gap-1">
            {/* 88px where the phone has room, so the next shape reads at a glance. */}
            <div className={desk ? 'w-[clamp(--spacing(24),8vw,--spacing(35))]' : short ? 'w-15' : 'w-22 max-narrow:w-19'}>
              <Chord name={then} fit dim fingers={false} />
            </div>
            <span className="text-body font-semibold text-label2">{then}</span>
          </div>
        </>
      )}
    </div>
  );
  const said = <StatusLine status={status} micLive={micLive} />;
  const metronome = <MetronomeControl tempo={tempo} running={!paused && phase === 'running'} live={micLive} run={epoch} />;
  const log = wide && <RunLog rows={view.log.map((r) => ({ left: Math.max(0, total - Math.floor(r.ms / 1000)), chord: r.chord, ok: r.ok }))} />;
  return (
    <Page>
      <Top title={task.title} clock={mmss(left)} clockLabel={`${left} seconds left`} capo end={{ label: 'End', onClick: onEnd }} rail={session?.rail(total ? played / total : 0)} />
      {kind === 'rotation' && (
        <div className={desk ? 'mt-5' : 'mt-3 tiny-phone:mt-2'}>
          <RingPath ring={ring} now={at} big={desk} />
        </div>
      )}
      {kind === 'trainer' && (
        <div className={desk ? 'mt-5' : 'mt-3 tiny-phone:mt-2'}>
          <Blocks shapes={ring} now={step} tally={micLive ? tally : undefined} />
        </div>
      )}
      <DrillBody target={view.shown} ring={ring} label={kind === 'rotation' ? `Now ${view.shown}, next ${then}` : `Target chord ${view.shown}`} fx={view.fx} beat={view.beat} heardAs={view.heardAs} live={micLive} count={count} last={last} best={best} newBest={best !== undefined && count > best} card={card} log={log} next={desk && kind === 'trainer' && ring[step + 1] ? <SideNext name={ring[step + 1] as string} /> : undefined} instruments={desk ? metronome : undefined} uncounted={!micLive} say={shortPhone && status ? said : undefined} sr={sr} />
      {/* Always laid out, so the body doesn't shrink and grow as the mic comes and goes. */}
      {!shortPhone && <div className={`pb-3 ${status ? '' : 'invisible'}`}>{said}</div>}
      <Foot above={!desk && metronome}>
        <DrillActs paused={paused} coached={coached} againKey="A" onPause={pause} onAgain={again} onSkip={onSkipNext} onEnd={onEnd} />
      </Foot>
    </Page>
  );
}
