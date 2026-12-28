import type { ReactNode } from 'react';
import { ArrowCounterClockwise, Pause, Play, SkipForward, X } from '../ui/icons';
import { useDesktop } from '../ui/media';
import { Act, Actions } from './frame';

/** What sits above a drill's actions (its metronome, its replay row). On a sideways phone the two share one row, which leaves the drill the height.
 * The first half never goes under its content, and a row of three pills there drops its icons, as the actions do beside three tools on the smallest. */
export function Foot({ above, children }: { above: ReactNode; children: ReactNode }) {
  return (
    <div className="shrink-0 sideways:flex sideways:items-center sideways:gap-4 sideways:pt-3 sideways:*:min-w-0 sideways:*:flex-1 sideways:*:pt-0 sideways:*:pb-0 sideways:*:first:min-w-max sideways:[&>:last-child:has(>:nth-child(3))_button]:px-3 sideways:[&>:last-child:has(>:nth-child(3))_button>svg]:hidden flat-phone:[&:has([data-tools]>:nth-child(3))>:last-child_button>svg]:hidden">
      {above}
      {children}
    </div>
  );
}

/** End sits apart on desktop (its own fixed width) so it is never mistaken for the next step. */
export function EndAct({ coached, onClick }: { coached: boolean; onClick: () => void }) {
  return (
    <div className="flex w-(--end-w) shrink-0">
      <Act kind="end" icon={<X size={22} weight="bold" />} label={coached ? 'End session' : 'End'} keys="Esc" onClick={onClick} />
    </div>
  );
}

/** A running drill's row: pause, start over, skip on in a session, and End on desktop (a phone has it at the top). */
export function DrillActs({ paused, coached, againKey, onPause, onAgain, onSkip, onEnd }: { paused: boolean; coached: boolean; againKey?: string; onPause: () => void; onAgain: () => void; onSkip: () => void; onEnd: () => void }) {
  const desk = useDesktop();
  return (
    <Actions>
      <Act kind="primary" icon={paused ? <Play size={22} weight="fill" aria-hidden /> : <Pause size={22} weight="fill" aria-hidden />} label={paused ? 'Resume' : 'Pause'} keys="Space" onClick={onPause} />
      <Act icon={<ArrowCounterClockwise size={22} weight="bold" aria-hidden />} label="Again" keys={againKey} onClick={onAgain} />
      {coached && <Act icon={<SkipForward size={22} weight="fill" aria-hidden />} label="Skip" keys="S" onClick={onSkip} />}
      {desk && <EndAct coached={coached} onClick={onEnd} />}
    </Actions>
  );
}
