import { ArrowCounterClockwise, CircleNotch, Pause, Play, SpeakerHigh, Stop } from '../ui/icons';
import { Button } from '../ui/Button';
import { Kbd } from '../ui/Kbd';
import type { usePlayback } from './usePlayback';

/* The riff drill's two buttons: Start, and beside it the riff played for the player before they try it, then Again once they have. */

type Playback = ReturnType<typeof usePlayback>;

export function StartPause({ phase, onClick, desk }: { phase: 'idle' | 'running' | 'paused'; onClick: () => void; desk: boolean }) {
  return (
    <Button className="flex-1" onClick={onClick}>
      {phase === 'running' ? <Pause size={22} weight="fill" aria-hidden /> : <Play size={22} weight="fill" aria-hidden />}
      {phase === 'idle' ? 'Start' : phase === 'paused' ? 'Resume' : 'Pause'}
      {desk && <Kbd onTint>Space</Kbd>}
    </Button>
  );
}

export function HearIt({ play, onClick, desk }: { play: Playback; onClick: () => void; desk: boolean }) {
  const on = play.at !== null;
  return (
    <Button kind="neutral" className="flex-1" onClick={onClick}>
      {play.starting ? <CircleNotch size={22} weight="bold" className="animate-spin motion-reduce:animate-none" aria-hidden /> : on ? <Stop size={22} weight="fill" aria-hidden /> : <SpeakerHigh size={22} weight="fill" aria-hidden />}
      {play.starting ? 'Loading' : on ? 'Stop' : 'Hear it'}{desk && <Kbd>H</Kbd>}
    </Button>
  );
}

export function Again({ onClick, desk }: { onClick: () => void; desk: boolean }) {
  return (
    <Button kind="neutral" className="flex-1" onClick={onClick}>
      <ArrowCounterClockwise size={22} weight="bold" aria-hidden />Again{desk && <Kbd>A</Kbd>}
    </Button>
  );
}

/** Why the last press made no sound, right above the button that tries again: on desktop, past Start and the gap. */
export function HearProblem({ play, desk }: { play: Playback; desk: boolean }) {
  if (!play.problem) return null;
  const said = <p role="alert" className={`text-subhead font-semibold text-bad ${desk ? 'pl-51 @5xl:pl-63' : 'text-center'}`}>{play.problem}</p>;
  return desk ? <div className="@container mx-auto -mb-2 mt-3 w-full max-w-440">{said}</div> : said;
}
