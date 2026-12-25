import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Check, HandTap, Hourglass, Pause, Play, SkipForward } from '../ui/icons';
import { useShortcuts } from '../app/shortcuts';
import { useDeskStep, useDesktop, useShortPhone } from '../ui/media';
import { useFlatPhone, useSidewaysPhone } from '../ui/orientation';
import { Ring } from '../ui/Ring';
import type { Outcome } from '../plan/run';
import type { Task } from '../store/model';
import { Uncounted } from './drill';
import { Button } from '../ui/Button';
import type { SessionBar } from './coachBar';
import { EndAct, Foot } from './drillFoot';
import { Act, Actions, mmss, Page, ResultTop, Stage, TaskCue, Top } from './frame';
import { AUTO_NEXT, ResultActions, useAutoNext } from './result';
import { useStopwatch } from './clock';
import { MetronomeControl, READ_TIMEOUT_MS, useDrillTempo } from './metronome';
import { useInputState, useMicLease } from '../audio/browser';
import { micSentence } from '../app/mic';
import { getPref } from '../store/prefs';

/** Desktop running-ring sizes by window step (icon rail, full nav, wide, extra wide). */
const RUN_RING = [320, 320, 400, 460] as const;

/** A timer task names no tempo of its own unless the routine set one: a slow, even pulse to start from. */
const TIMED_BPM = 60;

/** What the player is looking at: the clock running, held, or the task over (played out, or skipped part-way). */
type Phase = 'running' | 'paused' | 'ended' | 'skipped' | 'counted';

export type TimedProps = {
  task: Task;
  /** The mic couldn't be heard (or the drill isn't built): the clock is what's witnessed and nothing is scored. */
  uncounted: boolean;
  /** A take of this task counts so far; skipping an Again keeps it (takes.ts). */
  kept?: boolean;
  coached: boolean;
  /** What the coached session moves to next, or null on the last task; it starts by itself after AUTO_NEXT seconds. */
  nextLabel?: string | null;
  /** A coached session's rail and result bar; a task on its own has neither. */
  session?: SessionBar;
  onSettle: (outcome: Outcome, seconds: number) => void;
  onNext: () => void;
  onSkipNext: () => void;
  onEnd: () => void;
  /** Set when today's record couldn't be saved; the result stays up and says so. */
  note?: string | null;
};

/**
 * A task run on the clock alone. Every drill that isn't built yet lands here, so the session is
 * still playable end to end. Skipping stops the ring where it was and offers "Count it as done".
 */
export function Timed({ task, uncounted, kept, coached, nextLabel, session, onSettle, onNext, onSkipNext, onEnd, note }: TimedProps) {
  const desk = useDesktop();
  const shortPhone = useShortPhone(), flatPhone = useFlatPhone(), sideways = useSidewaysPhone();
  const step = useDeskStep();
  const [held, setPhase] = useState<Phase>('running');
  const total = task.seconds;
  const [played, reset] = useStopwatch(held === 'running', total);
  // Picking and the drills not built yet still want a pulse: the click follows the clock (quiet when held) and
  // remembers the tempo per task. Nothing is scored, so only the player's own steps and a long break move it.
  const tempo = useDrillTempo(`timed:${task.drill}:${task.title}`, task.tempo ?? TIMED_BPM);
  const [take, setTake] = useState(0);
  // Read as each run starts: `kept` also turns true when this run itself counts.
  const [earlier, setEarlier] = useState(kept);
  // The click runs on the mic's clock: a coached session's lease has it live, a timer on its own may not.
  const mic = useInputState();
  const micLive = mic.status === 'live';
  // A timer doesn't listen, so asking for the click opens the mic for it, as the riff drill's Start
  // does; this screen's lease turns it off again when the task leaves. A coached session keeps its own
  // mic, so only a timer on its own wakes one. The saved input is read ahead so the open runs inside the
  // tap itself, which iOS requires of a new audio graph.
  const lease = useMicLease();
  // Null until read: a tap before then would open the default input rather than the saved one.
  // A read that never answers falls back to the default, as a failed one does, rather than holding the click.
  const [input, setInput] = useState<{ id: string | undefined } | null>(null);
  useEffect(() => {
    let live = true;
    const settle = (id: string | undefined) => live && setInput({ id });
    const stall = setTimeout(() => {
      console.error('Timed: saved input unread', new Error(`no answer in ${READ_TIMEOUT_MS} ms`));
      settle(undefined);
    }, READ_TIMEOUT_MS);
    getPref('inputDeviceId').then(
      (id) => settle(id),
      (e: unknown) => {
        // Without the saved choice the browser's default input still works.
        console.error('Timed: saved input unreadable', e);
        settle(undefined);
      },
    ).finally(() => clearTimeout(stall));
    return () => {
      live = false;
      clearTimeout(stall);
    };
  }, []);
  // `taps` counts the player's taps; the click starts when the mic a tap opened goes live. `answered` is
  // the last tap the click answered: a ref, since it's bookkeeping, never something to render.
  const [taps, setTaps] = useState(0);
  const asked = taps > 0;
  const answered = useRef(0);
  // While an open is under way (or the saved input is still being read) the toggle rests disabled: a
  // second tap would start a second open.
  const wake = coached || mic.status === 'starting' || input === null ? undefined : () => {
    setTaps((n) => n + 1);
    lease.start(input.id);
  };
  // The click is switched on once the mic is live, never before: a refused mic leaves no click on that
  // the player can't see or turn off, nor a saved "on" to start by itself next time. Read as an event, so
  // turning the click off later doesn't switch it straight back on. Each tap is answered once: a mic
  // that drops and comes back live later must not switch on a click the player has since turned off.
  const startClick = useEffectEvent(() => {
    if (answered.current === taps) return;
    answered.current = taps;
    if (!tempo.on) tempo.toggle();
  });
  useEffect(() => {
    // Before the past runs are read the toggle does nothing, so the tap waits for them too.
    if (asked && micLive && tempo.ready) startClick();
  }, [asked, micLive, tempo.ready]);
  // Said only after a tap asked for the click: a timer has no other use for the mic, so it isn't nagged about.
  const micNote = asked && !micLive && mic.status !== 'starting' && mic.status !== 'off' && mic.status !== 'prompt' ? micSentence(mic) : null;
  const left = Math.max(0, total - played);
  // Running out of time is derived, not set, so the end can't lag a render behind the clock.
  const phase: Phase = held === 'running' && played >= total ? 'ended' : held;

  const over = phase === 'ended' || phase === 'skipped' || phase === 'counted';
  const outcome: Outcome = phase === 'skipped' ? 'skipped' : phase === 'counted' ? 'counted' : uncounted ? 'uncounted' : 'done';
  const settledSeconds = phase === 'ended' ? total : Math.min(played, total);
  // Keyed to the ending and its outcome (a skip can turn into Count it), not to the callback's identity.
  const settle = useEffectEvent((o: Outcome, seconds: number) => onSettle(o, seconds));
  useEffect(() => {
    if (over) settle(outcome, settledSeconds);
  }, [over, outcome, settledSeconds]);
  // A task played out keeps its tempo for next time; a skipped one wasn't played at it.
  const keepTempo = useEffectEvent(() => tempo.settle(undefined));
  useEffect(() => {
    if (phase === 'ended') keepTempo();
  }, [phase]);

  // A skipped task waits for a choice (Count it as done or move on); a played one moves on by itself.
  const [auto, restartAuto] = useAutoNext(coached && phase === 'ended' && !note, onNext);

  // Once an Again was skipped, Skip leaves with the earlier take, counted since or not; anywhere else it drops the drill.
  const keeps = earlier && (phase === 'skipped' || phase === 'counted');
  const skipNext = keeps ? onNext : onSkipNext;

  const pause = () => setPhase((p) => (p === 'running' ? 'paused' : p === 'paused' ? 'running' : p));
  const skip = () => setPhase('skipped');
  const again = () => {
    reset();
    restartAuto();
    setTake((t) => t + 1);
    setEarlier(kept);
    setPhase('running');
  };
  useShortcuts(
    over
      ? { a: again, Enter: onNext, ...(coached ? { s: skipNext } : {}), Escape: session?.exit ?? onEnd }
      : { Space: pause, s: skip, a: again, ...(micLive ? { m: tempo.toggle } : wake ? { m: wake } : {}), Escape: onEnd },
    { modal: false },
  );

  // The running ring grows with the window; a finished one is a fixed 340.
  // On the shortest phones it starts smaller; on any phone it gives up what the chords and a note need (`fit`).
  const size = desk ? (over ? 340 : RUN_RING[step]) : over && sideways ? 136 : shortPhone && !over ? 140 : 248, hollow = desk ? 300 : sideways ? 136 : 220;
  const stroke = desk ? 12 : 10;

  if (over) {
    const full = phase === 'ended';
    const sr = phase === 'counted' ? `${mmss(played)} of ${mmss(total)}. Counted as done.` : phase === 'skipped' ? `Skipped at ${mmss(played)} of ${mmss(total)}.${earlier ? ' Earlier take kept.' : ''}` : uncounted ? 'Time played. Nothing counted.' : `${task.title}, ${mmss(total)} played.`;
    const colour = !full || uncounted ? 'var(--label3-graphic)' : 'var(--ok)';
    return (
      <Page sr={sr}>
        {session ? session.top : <ResultTop title={task.title} onClose={onEnd} />}
        <div className={desk ? 'mx-auto mt-auto flex w-full max-w-(--result-w) flex-col items-center gap-6 rounded-panel bg-cell card-edge py-(--pad-timed-y)' : 'flex min-h-0 flex-1 flex-col items-center justify-center gap-6 sideways:flex-row sideways:gap-10'}>
          {full && uncounted ? (
            // Nothing heard, so no progress to draw: a hollow dashed ring holds the time played.
            <div className="relative grid shrink-0 place-items-center rounded-full border-[3px] border-dashed border-label3-graphic" style={{ width: hollow, height: hollow }}>
              <div className="flex flex-col items-center gap-2">
                <Hourglass size={desk ? 40 : 32} weight="bold" className="text-label2" aria-hidden />
                <span className={`num font-bold ${desk ? 'text-display-m' : 'text-display-s'}`}>{mmss(settledSeconds)}</span>
              </div>
            </div>
          ) : (
            <Ring size={size} stroke={stroke} value={settledSeconds / total} color={colour}>
              <div className="flex flex-col items-center gap-1">
                {full && <Check size={desk ? 40 : 32} weight="bold" className="fx-pop text-ok" aria-hidden />}
                <span className={`num font-bold ${desk ? 'text-display-m' : 'text-display-s'}`}>{mmss(settledSeconds)}</span>
                {!full && <span className="num text-callout text-label2">/ {mmss(total)}</span>}
              </div>
            </Ring>
          )}
          <div className="contents sideways:flex sideways:flex-col sideways:items-center sideways:gap-3">
            {phase === 'ended' && uncounted && <Uncounted />}
            {phase === 'skipped' && (
              // A side offer, not a step: shorter than the action row so it doesn't read as one of its buttons.
              <Button kind="outline" onClick={() => setPhase('counted')} className={`h-12! gap-2.5 px-4! text-label! ${desk ? 'text-title3!' : 'text-body!'}`}>
                <HandTap size={20} weight="bold" aria-hidden />
                Count it as done
              </Button>
            )}
            {phase === 'counted' && (
              <span role="status" className="fx-pop inline-flex h-12 items-center gap-2 rounded-full bg-ok/15 px-4 text-body font-semibold text-ok">
                <Check size={18} weight="bold" aria-hidden />
                Counted
              </span>
            )}
            {/* Holds its line once counted, so the ring doesn't move under the tap. */}
            {earlier && !full && <p className={`-mt-2 text-callout sideways:mt-0 text-label2 ${phase === 'skipped' ? '' : 'invisible'}`}>Earlier take kept</p>}
            {note && <p role="alert" className="px-4 text-center text-footnote text-bad">{note}</p>}
          </div>
        </div>
        {coached && nextLabel !== undefined ? (
          <ResultActions coached next={nextLabel ?? 'Finish'} left={phase === 'ended' ? auto : undefined} of={AUTO_NEXT} onAgain={again} onNext={onNext} onSkip={skipNext} skipHint={keeps ? 'Move on with the earlier take' : undefined} />
        ) : (
          // A timer run the mic never heard has nothing to retry for: Done leads.
          <ResultActions onAgain={again} onDone={onNext} />
        )}
      </Page>
    );
  }

  const ringValue = total ? played / total : 0;
  const paused = phase === 'paused';
  const ring = (
    <Ring size={size} stroke={stroke} value={ringValue} color={paused ? 'var(--label3-graphic)' : 'var(--tint)'} fit={!desk}>
      <div className="flex flex-col items-center gap-1">
        <span className={`num font-bold ${desk ? 'text-display-m' : 'text-[min(var(--text-display-s),26cqw)]'} ${paused ? 'text-label2' : ''}`}>{mmss(left)}</span>
        {paused && <Pause size={desk ? 26 : 22} weight="fill" className="text-label2" aria-label="Paused" />}
      </div>
    </Ring>
  );
  return (
    <Page sr={paused ? 'Paused.' : `${mmss(left)} left.`}>
      <Top title={task.title} end={{ label: 'End', onClick: onEnd }} rail={session?.rail(ringValue)} />
      {desk ? (
        <div className="grid min-h-0 flex-1 py-4">
          <Stage label={task.title}>
            <div className="flex flex-wrap items-center justify-center gap-x-(--gap-stage-wide) gap-y-8">
              {ring}
              <TaskCue task={task} big />
            </div>
          </Stage>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 py-3 tiny-phone:gap-3 tiny-phone:py-2 sideways:flex-row sideways:gap-10">
          <div className="contents sideways:block sideways:shrink-0">{ring}</div>
          <TaskCue task={task} big={false} width={task.note && (flatPhone || (shortPhone && task.chords?.length !== 3)) ? 76 : undefined} />
        </div>
      )}
      {micNote && <p role="alert" className={`px-4 pb-3 text-footnote text-bad ${desk ? '' : 'text-center'}`}>{micNote}</p>}
      <Foot above={<MetronomeControl tempo={tempo} running={phase === 'running'} live={micLive} wake={wake} run={take} tone="strum" bar />}>
        <Actions>
          <Act kind={paused ? 'primary' : 'neutral'} icon={paused ? <Play size={22} weight="fill" aria-hidden /> : <Pause size={22} weight="fill" aria-hidden />} label={paused ? 'Resume' : 'Pause'} keys="Space" onClick={pause} />
          <Act icon={<SkipForward size={22} weight="fill" aria-hidden />} label="Skip" keys="S" onClick={skip} />
          {desk && <EndAct coached={coached} onClick={onEnd} />}
        </Actions>
      </Foot>
    </Page>
  );
}
