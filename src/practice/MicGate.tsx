import { useEffect, useRef } from 'react';
import { ArrowCounterClockwise, Hourglass, Microphone, MicrophoneSlash, Pause } from '../ui/icons';
import { useInputState } from '../audio/browser';
import type { MicLease } from '../audio/lease';
import { micSentence } from '../app/mic';
import { getPref } from '../store/prefs';
import { LiveMeter } from '../ui/feedback';
import { InfoTip } from '../ui/InfoTip';
import { useDesktop } from '../ui/media';
import { DeskDialog } from '../ui/overlays';
import type { Task } from '../store/model';
import { useShortcuts } from '../app/shortcuts';
import { EndAct } from './drillFoot';
import { Act, Actions, CloseButton, DeskDrill, mmss, Page, SideCard, Top } from './frame';

const WAITING = new Set(['starting', 'prompt', 'off']);
const noop = () => {};
const TIMER = { Icon: Hourglass, label: 'Run on a timer', long: 'Run on a timer instead' };
const REQUEST_TIP = 'Your browser is asking. Pick Always allow and it stops asking every session.';
const FIX_TIP = 'Use the lock or tune icon in the address bar, set Microphone to Allow, then Try again.';

function Halo({ waiting, size }: { waiting: boolean; size: 'sm' | 'lg' }) {
  const box = size === 'lg' ? 'size-36' : 'size-32';
  const disc = size === 'lg' ? 'size-28' : 'size-24';
  const Icon = waiting ? Microphone : MicrophoneSlash;
  return (
    <div className={`relative grid place-items-center ${box}`}>
      {waiting && <span className="halo-breathe absolute inset-0 rounded-full bg-tint/30" aria-hidden />}
      <span className={`relative grid place-items-center rounded-full ${disc} ${waiting ? 'bg-tint text-on-tint' : 'bg-bad/12 text-bad shadow-[inset_0_0_0_2px_var(--bad)]'}`}>
        <Icon size={size === 'lg' ? 52 : 44} weight={waiting ? 'fill' : 'bold'} aria-hidden />
      </span>
    </div>
  );
}

/**
 * Before a drill that listens: asks for the microphone through the app's one lease and says where it
 * stands. Granted moves on (nothing listens yet, so the run is timed); blocked says why inline and offers a retry or the timer. No session has
 * started, so the way out is a close, not End. `lease` belongs to the session, so the mic the gate opens stays on for the drill that listens after it.
 */
export function MicGate({ task, lease, without = TIMER, onContinue, onClose }: { task: Task; lease: Pick<MicLease, 'start'>; /** What `onContinue` leads to when the microphone stays off. */ without?: typeof TIMER; onContinue: () => void; onClose: () => void }) {
  const desk = useDesktop();
  const state = useInputState();
  const waiting = WAITING.has(state.status);
  const asked = useRef(false);

  const ask = () => {
    void getPref('inputDeviceId').then(
      (id) => lease.start(id),
      // Without the saved choice the browser's default input still works.
      () => lease.start(),
    );
  };
  useEffect(() => {
    if (state.status === 'live') onContinue();
    else if (!asked.current && state.status !== 'denied') {
      asked.current = true;
      ask();
    }
    // The gate asks once on arrival and reacts to state changes; `ask` and `onContinue` are stable per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  const title = waiting ? 'Allow the microphone' : state.status === 'denied' ? 'Microphone blocked' : 'No microphone';
  const tip = <InfoTip text={waiting ? REQUEST_TIP : FIX_TIP} />;
  const sr = waiting ? 'Waiting for microphone permission.' : micSentence(state);
  const timer = <Act kind={waiting ? 'quiet' : 'neutral'} icon={<without.Icon size={waiting ? 20 : 22} weight="bold" aria-hidden />} label={waiting ? without.long : without.label} onClick={onContinue} />;
  const retry = <Act kind="primary" icon={<ArrowCounterClockwise size={22} weight="bold" aria-hidden />} label="Try again" keys="Enter" onClick={ask} />;

  // The keys the hints name: Esc closes, Enter tries again once the browser has answered.
  useShortcuts({ Escape: onClose, ...(waiting ? {} : { Enter: ask }) });

  if (desk) {
    // The gate is a dialog over the drill it guards (dimmed, inert).
    return (
      <Page sr={sr}>
        <div className="flex min-h-0 flex-1 flex-col" inert aria-hidden>
          <Top title={task.title} clock={mmss(task.seconds)} />
          <DeskDrill
            label={task.title}
            // Empty: the dialog would cover all but a sliver of a letter.
            stage={null}
            side={
              <SideCard label="Input level">
                <LiveMeter level={null} bars={22} height={56} barWidth={9} gap={4} spread />
              </SideCard>
            }
          />
          <Actions>
            <Act kind="primary" icon={<Pause size={22} weight="fill" aria-hidden />} label="Pause" keys="Space" onClick={noop} />
            <Act icon={<ArrowCounterClockwise size={22} weight="bold" aria-hidden />} label="Again" keys="A" onClick={noop} />
            <EndAct coached={false} onClick={noop} />
          </Actions>
        </div>
        <DeskDialog open bare onClose={onClose} title={title} size="md" footer={<>{timer}{!waiting && retry}</>}>
          {/* The title names the reason and the tip says how to fix it; the full sentence is the live region's. */}
          <div className="flex flex-col items-center gap-6 px-8 pt-10 pb-8" role={waiting ? undefined : 'alert'}>
            <Halo waiting={waiting} size="sm" />
            <h2 className="flex items-center text-center text-title2 font-bold">
              {title}
              <span className="ml-1">{tip}</span>
            </h2>
          </div>
        </DeskDialog>
      </Page>
    );
  }
  return (
    <Page sr={sr}>
      <div className="flex items-center gap-3">
        <CloseButton onClick={onClose} />
        <h1 className="min-w-0 flex-1 truncate text-center text-body font-bold">{task.title}</h1>
        <span className="size-11 shrink-0" aria-hidden />
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 sideways:flex-row" role={waiting ? undefined : 'alert'}>
        <Halo waiting={waiting} size="lg" />
        <h2 className="flex items-center text-title2 font-bold">
          {title}
          <span className="ml-1">{tip}</span>
        </h2>
      </div>
      {waiting ? (
        <Actions bounded>{timer}</Actions>
      ) : (
        <div className="flex w-full shrink-0 mx-auto max-w-(--result-w) flex-col gap-2.5 [&>div]:flex-none! sideways:flex-row sideways:[&>div]:flex-1!">
          {retry}
          {timer}
        </div>
      )}
    </Page>
  );
}
