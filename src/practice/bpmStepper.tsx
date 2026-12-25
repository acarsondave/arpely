import type { ReactNode } from 'react';
import { Metronome, Minus, Plus } from '../ui/icons';
import { useDesktop } from '../ui/media';

const MIN_BPM = 40;
const MAX_BPM = 200;
const BPM_STEP = 5;

/** A tempo as a big number between − and +, held inside [min, max]. */
export function BpmStepper({ bpm, onChange, min = MIN_BPM, max = MAX_BPM, step = BPM_STEP }: { bpm: number; onChange: (bpm: number) => void; min?: number; max?: number; step?: number }) {
  const desk = useDesktop();
  const button = (d: number, label: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={label}
      disabled={d < 0 ? bpm <= min : bpm >= max}
      onClick={() => onChange(Math.min(max, Math.max(min, bpm + d)))}
      className="press grid size-14 place-items-center rounded-full bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)] disabled:opacity-40"
    >
      {icon}
    </button>
  );
  return (
    <div className="flex items-center justify-center gap-4" role="group" aria-label="Tempo">
      {button(-step, 'Slower', <Minus size={22} weight="bold" aria-hidden />)}
      <div className="flex min-w-36 flex-col items-center" aria-live="polite">
        <span className={`num leading-none font-bold ${desk ? 'text-display-m' : 'text-display-s'}`}>{bpm}</span>
        <span className="mt-1 flex items-center gap-1 text-subhead font-semibold text-label2">
          <Metronome size={16} weight="bold" aria-hidden />
          bpm
        </span>
      </div>
      {button(step, 'Faster', <Plus size={22} weight="bold" aria-hidden />)}
    </div>
  );
}
