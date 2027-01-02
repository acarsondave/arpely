import { useEffect, useEffectEvent, useState } from 'react';
import { useShortcuts } from '../app/shortcuts';
import { useInputState } from '../audio/browser';
import { EarRoom } from '../audio/earRoom';
import type { MicLease } from '../audio/lease';
import { VoiceDisc } from '../drills/earPicture';
import { EAR_SECONDS, earScore, needsMic, partTitle } from '../drills/earPlan';
import { FIRST_RANGE, ORDER } from '../ear/notes';
import { addRuns, nextTune, songFor, standing, today, type EarLog, type EarRun, type Part } from '../ear/path';
import { FindNote, LearnSet, TellSet } from '../ear/stages';
import { TuneHunt } from '../ear/tuneHunt';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { ArrowRight, Play } from '../ui/icons';
import { useDesktop } from '../ui/media';
import { useStopwatch } from './clock';
import type { SessionBar } from './coachBar';
import { DrillActs, EndAct } from './drillFoot';
import { EarAbout } from './EarAbout';
import { EarDone } from './earDone';
import { useEarQuiet } from './earQuiet';
import { stageLine, useEarRecord } from './earRecord';
import { EarScreen } from './earScreen';
import { FindView, LearnView, TellView, TuneView } from './earStages';
import { Act, Actions, mmss, Page, ResultTop, Top } from './frame';
import { MicGate } from './MicGate';
import { AUTO_NEXT, ResultActions, SaveNote, useAutoNext, useOnEnd } from './result';
import { DrillLoading } from './sessionFrame';

/** Less time than this is not worth starting something new in, seconds. */
const LEAST = 60;
/** Somebody who has put the guitar down isn't kept in a question for ever, seconds. */
const GRACE = 25;
/** How long the last answer stays up: a wrong one has its notes to play. */
const HOLD = { right: 1.6, wrong: 4.5 };

type EarPathProps = {
  task: Task;
  coached: boolean;
  log: EarLog;
  /** Keeps a finished or broken-off part at once: leaving halfway loses nothing. */
  onKeep: (run: EarRun) => void;
  lease: Pick<MicLease, 'start'>;
  bestOf: (unit: string) => number | undefined;
  nextLabel?: string | null;
  session?: SessionBar;
  onSettle: (outcome: Outcome, seconds: number, score?: { value: number; unit: string; best: boolean }) => void;
  onNext: () => void;
  onSkipNext: () => void;
  onEnd: () => void;
  note?: string | null;
};

/** Ear training: today's part of the path through Grade 1 (src/ear/path.ts), against one clock. */
export function EarPath(p: EarPathProps) {
  const [take, setTake] = useState(0);
  const quiet = useEarQuiet();
  // Going on without the microphone is for this sitting. Only the switch in the setup is remembered.
  const [without, setWithout] = useState(false);
  if (quiet.on === null) return <DrillLoading title={p.task.title} onClose={p.onEnd} />;
  return <Sitting key={take} {...p} quiet={quiet.on || without} onQuiet={() => setWithout(true)} onAgain={() => setTake((n) => n + 1)} />;
}

function Sitting({ task, coached, log, onKeep, lease, bestOf, nextLabel, session, onSettle, onNext, onSkipNext, onEnd, note, quiet, onQuiet, onAgain }: EarPathProps & { quiet: boolean; onQuiet: () => void; onAgain: () => void }) {
  const desk = useDesktop();
  const mic = useInputState();
  const total = task.seconds || EAR_SECONDS;
  const [parts, setParts] = useState<Part[]>(() => today(log, Date.now(), total));
  const [at, setAt] = useState(0);
  const [endsAt, setEndsAt] = useState(() => parts[0]?.seconds ?? total);
  const [runs, setRuns] = useState<EarRun[]>([]);
  const [held, setHeld] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const part = parts[at];
  const over = !part;
  const gated = !!part && needsMic(part.kind) && !quiet && mic.status !== 'live';
  // The clock stands still for the lesson, which is read at any speed, while something is heard again, and while the microphone is away.
  const [played] = useStopwatch(!held && !replaying && !over && !gated && part.kind !== 'about' && !(part.kind === 'note' && quiet), Infinity);
  const left = Math.max(0, total - played);

  const keep = (run: EarRun) => {
    setRuns((r) => [...r, run]);
    onKeep(run);
  };
  const partOver = (run: EarRun | null) => {
    if (!part) return;
    if (run) keep(run);
    const all = addRuns(log, run ? [...runs, run] : runs);
    let next = parts.slice(at + 1);
    // Finding a note takes two minutes, a tune sometimes one: go on with what the time is for.
    if (!next.length && run && left >= LEAST) {
      if (part.kind === 'note') next = today(all, Date.now(), left);
      else if (part.kind === 'tune') next = [{ ...part, recall: false, ...nextTune(standing(all, Date.now()).runs), seconds: left }];
    }
    setParts([...parts.slice(0, at + 1), ...next]);
    setAt(at + 1);
    setEndsAt(next.length > 1 ? Math.min(total, played + (next[0]?.seconds ?? 0)) : total);
  };

  // Finding your note is nothing without a microphone: it is passed over, and a common range is used.
  const pass = part?.kind === 'note' && quiet ? () => partOver({ at: Date.now(), kind: 'note', quiet: true }) : undefined;

  useOnEnd(over, () => {
    const score = earScore(runs);
    const before = score && bestOf(score.unit);
    onSettle(runs.length > 0 ? 'done' : 'skipped', played, score && { ...score, best: before !== undefined && score.value > before });
  });
  const [auto, restartAuto] = useAutoNext(coached && over && !note, onNext);
  const again = () => {
    restartAuto();
    onAgain();
  };
  const pause = () => setHeld((h) => !h);
  const skip = coached ? { s: onSkipNext } : {};
  useShortcuts(over ? { a: again, Enter: onNext, Escape: session?.exit ?? onEnd, ...skip } : { ...(part.kind !== 'about' && !pass && { Space: pause }), ...(pass && { Enter: pass }), Escape: onEnd, ...skip }, { modal: false });

  if (over) {
    return (
      <Page>
        {session ? session.top : <ResultTop title={task.title} onClose={onEnd} />}
        <EarDone runs={runs} log={addRuns(log, runs)} />
        <SaveNote note={note} />
        {coached && nextLabel !== undefined ? <ResultActions coached next={nextLabel ?? 'Finish'} left={auto} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={onSkipNext} /> : <ResultActions onAgain={again} onDone={onNext} />}
      </Page>
    );
  }
  if (gated) return <MicGate task={{ ...task, title: partTitle(part), seconds: left }} lease={lease} without={{ Icon: Play, label: 'Go on without it', long: 'Go on without it' }} onContinue={onQuiet} onClose={onEnd} />;

  // The test has its own pace, and the lesson none.
  const timed = part.kind !== 'test' && part.kind !== 'about' && !pass;
  const top = <Top title={partTitle(part)} capo={needsMic(part.kind)} {...(timed && { clock: mmss(left), clockLabel: `${left} seconds left` })} end={desk ? undefined : { label: 'End', onClick: onEnd }} rail={session?.rail(Math.min(1, played / total))} />;
  if (part.kind === 'about') return <EarAbout top={top} done="Start" end={{ coached, onClick: onEnd }} onDone={() => partOver({ at: Date.now(), kind: 'about' })} />;
  if (pass) {
    const go = (
      <Actions>
        <Act kind="primary" icon={<ArrowRight size={22} weight="bold" aria-hidden />} label="Go on" keys="Enter" onClick={pass} />
        {desk && <EndAct coached={coached} onClick={onEnd} />}
      </Actions>
    );
    return <EarScreen top={top} words={{ say: 'This one needs the mic', sub: 'Without it, a common range is used' }} picture={<VoiceDisc is="off" />} ears="none" acts={go} />;
  }
  const acts = <DrillActs paused={held} coached={coached} onPause={pause} onAgain={onAgain} onSkip={onSkipNext} onEnd={onEnd} />;
  return <PartRun key={at} part={part} log={log} runs={runs} quiet={quiet} paused={held} past={timed ? played - endsAt : -1} left={left} top={top} acts={acts} title={task.title} onEnd={onEnd} onOver={partOver} onLeft={keep} onReplaying={setReplaying} />;
}

type PartRunProps = {
  part: Part;
  log: EarLog;
  runs: readonly EarRun[];
  quiet: boolean;
  paused: boolean;
  /** Seconds past the part's end; below zero while it has time. */
  past: number;
  left: number;
  top: React.ReactNode;
  acts: React.ReactNode;
  title: string;
  onEnd: () => void;
  onOver: (run: EarRun | null) => void;
  /** Broken off: closed, or the microphone went away. */
  onLeft: (run: EarRun) => void;
  /** Something asked for is sounding again: that costs no time. */
  onReplaying: (on: boolean) => void;
};

/** One exercise from its first sound to its last answer. */
function PartRun({ part, log, runs, quiet, paused, past, left, top, acts, title, onEnd, onOver, onLeft, onReplaying }: PartRunProps) {
  const [trouble, setTrouble] = useState<string | null>(null);
  const record = useEarRecord(part, quiet, paused);
  const [room] = useState(() => new EarRoom(setTrouble, () => record.log));
  const [stage, setStage] = useState<FindNote | LearnSet | TellSet | TuneHunt | null>(null);
  const [here] = useState(() => standing(addRuns(log, runs), Date.now()));

  // It ends once: moving on takes this screen away, which would otherwise keep the same answers again.
  const [ended] = useState(() => new Set<object>());
  /** From memory: when the last new note of the tune came back, on the same clock as `past`. */
  const [cameBack, setCameBack] = useState(-Infinity);
  const newNote = useEffectEvent(() => setCameBack(past));
  const close = (made: NonNullable<typeof stage>) => {
    if (ended.has(made)) return undefined;
    ended.add(made);
    made.end();
    const run = made.run(Date.now());
    record.log?.mark('result', JSON.stringify(run));
    return run;
  };
  const over = (made: NonNullable<typeof stage>) => {
    const run = close(made);
    if (run !== undefined) onOver(run);
  };
  const finish = useEffectEvent(over);
  const leave = useEffectEvent((made: NonNullable<typeof stage>) => {
    const run = close(made);
    if (run) onLeft(run);
  });

  useEffect(() => {
    let live = true;
    let last: (() => void) | undefined;
    let made: NonNullable<typeof stage> | undefined;
    room.open(quiet || !needsMic(part.kind)).then(
      (io) => {
        if (!live) return;
        const it = part.kind === 'note' ? new FindNote(io) : part.kind === 'learn' ? new LearnSet(io, part, here.range ?? FIRST_RANGE, songFor(here, part.on ?? 'P5')) : part.kind === 'tune' ? new TuneHunt(io, part) : new TellSet(io, part);
        made = it;
        let line = '';
        const note = () => {
          const now = stageLine(it.state);
          if (now !== line) record.log?.mark('state', now);
          line = now;
        };
        note();
        it.subscribe(note);
        if (it instanceof TuneHunt && it.state.recall) {
          let most = 0;
          it.subscribe(() => {
            const right = it.run(0)?.right ?? 0;
            if (right > most) newNote();
            most = right;
          });
        }
        // The last answer stays up long enough to be read, and heard when it was wrong.
        it.subscribe(() => {
          onReplaying(it.state.replaying);
          if (it.state.replaying) {
            last?.();
            last = undefined;
            return;
          }
          if (last || (it instanceof FindNote ? it.state.phase !== 'done' : it instanceof TuneHunt ? !it.state.recall || it.state.phase !== 'done' : !it.state.full)) return;
          const wrong = it instanceof TellSet ? it.state.verdict === false : it instanceof LearnSet && it.state.verdict?.right === false;
          last = io.later(() => live && finish(it), wrong ? HOLD.wrong : HOLD.right);
        });
        setStage(it);
        if (!(it instanceof FindNote)) it.start();
      },
      (err: unknown) => {
        console.warn('Ear training could not load its notes.', err);
        if (live) setTrouble('The notes didn’t load. End, then try again.');
      },
    );
    // A closed tab gives no unmount. One the browser only sets aside comes back with its answers.
    const closing = (e: PageTransitionEvent) => !e.persisted && made && leave(made);
    addEventListener('pagehide', closing);
    return () => {
      live = false;
      onReplaying(false);
      removeEventListener('pagehide', closing);
      if (made) leave(made);
    };
    // One exercise per mount; the part never changes under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!stage) return;
    if (paused) room.pause();
    else room.resume();
  }, [paused, stage, room]);

  // Time up: a question already asked may be answered, a tune or a note to find just ends.
  // A tune coming back from memory isn't broken off while it comes, up to a minute more.
  const timeUp = !!stage && past >= 0;
  const grace = stage instanceof TuneHunt ? Math.min(LEAST, cameBack + GRACE) : stage instanceof FindNote ? 0 : GRACE;
  const waited = timeUp && past >= grace;
  useEffect(() => {
    if (timeUp) stage?.timeUp();
  }, [timeUp, stage]);
  useEffect(() => {
    if (waited && stage) finish(stage);
  }, [waited, stage]);

  if (!stage) return trouble ? <DrillFailed title={title} why={trouble} onClose={onEnd} /> : <DrillLoading title={title} onClose={onEnd} />;
  const view = { room, paused, trouble, top, acts, left };
  if (stage instanceof FindNote) return <FindView stage={stage} {...view} />;
  if (stage instanceof LearnSet) return <LearnView stage={stage} {...view} />;
  if (stage instanceof TellSet) return <TellView stage={stage} songs={Object.fromEntries(ORDER.map((on) => [on, songFor(here, on)]))} {...view} />;
  return <TuneView stage={stage} onNext={() => over(stage)} {...view} />;
}

function DrillFailed({ title, why, onClose }: { title: string; why: string; onClose: () => void }) {
  return (
    <Page>
      <ResultTop title={title} onClose={onClose} />
      <p role="alert" className="m-auto text-center text-body text-bad">
        {why}
      </p>
    </Page>
  );
}
