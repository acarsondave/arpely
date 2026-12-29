/* Microphone: the switch, state and input picker; on desktop a Live card
   beside it with the large meter, so a strum shows which input is hearing the guitar. */
import { useInputLevel, useInputState } from '../audio/browser';
import { useHearing } from '../audio/hearing';
import { MicControl } from '../app/mic';
import { Headphones } from './Headphones';
import { LiveMeter } from '../ui/feedback';
import { MicrophoneSlash } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { useDesktop } from '../ui/media';

function Live() {
  const live = useInputState().status === 'live';
  const level = useInputLevel();
  const heard = useHearing();
  return (
    <section aria-label="Live input" className="rounded-card bg-cell p-4 card-edge">
      <div className="mb-4 flex min-h-11 items-center justify-between gap-3">
        <h3 className="flex items-center gap-1 text-headline font-semibold">
          Live
          <InfoTip text="Strum a chord. The bars move with what this input hears." />
        </h3>
        {live ? (
          <span className="flex items-center gap-1.5 text-subhead text-label2">
            <span className={`size-2 rounded-full ${heard ? 'bg-ok' : 'bg-track'}`} aria-hidden />
            {heard ? 'Hearing you' : 'Strum to test'}
          </span>
        ) : (
          <MicrophoneSlash size={20} weight="bold" className="text-label2" aria-label="Not listening" />
        )}
      </div>
      <LiveMeter level={live ? level : null} bars={24} height={80} barWidth={8} gap={3} spread />
    </section>
  );
}

export function Mic() {
  const desk = useDesktop();
  const control = (
    <div>
      <div className="rounded-card bg-cell p-4 card-edge">
        <MicControl picker />
      </div>
      <Headphones />
    </div>
  );
  if (!desk) return control;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(--spacing(75),--spacing(95))] items-start gap-4">
      {control}
      <Live />
    </div>
  );
}
