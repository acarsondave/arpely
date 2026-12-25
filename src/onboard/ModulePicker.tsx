import { useState } from 'react';
import { Check, Ear } from '../ui/icons';
import { MODULES } from '../plan/curriculum';
import { Button } from '../ui/Button';
import { useDesktop } from '../ui/media';
import { Overlay } from '../ui/parts';

/** Phone: a sheet group, rows split by outer hairlines that survive the press fill. Desktop: a quiet well of 48px hover rows. */
export function ModulePicker({ open, at, suggested, onPick, onClose }: { open: boolean; at: number; suggested: number; onPick: (n: number) => void; onClose: () => void }) {
  const desk = useDesktop();
  const [pick, setPick] = useState(at);
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title="Start at"
      size="sm"
      setupKit
      footer={
        <Button flat size={desk ? 'desk' : 'md'} className={desk ? '' : 'w-full'} onClick={() => onPick(pick)}>
          Start at Module {pick}
        </Button>
      }
    >
      <ul role="radiogroup" aria-label="Choose a module" className={`overflow-hidden rounded-card ${desk ? 'mx-5 mb-4 bg-cell2/60' : 'bg-(--sheet-cell) [&>*+*]:hair-above'}`}>
        {MODULES.map((m) => (
          <li key={m.n}>
            <button
              type="button"
              role="radio"
              aria-checked={m.n === pick}
              onClick={() => setPick(m.n)}
              className={`press flex w-full items-center gap-3 px-4 text-left ${desk ? 'hover-fill min-h-12 focus-visible:-outline-offset-2!' : 'min-h-13'}`}
            >
              <span className={`num grid size-8 shrink-0 place-items-center rounded-full text-footnote font-bold ${m.n === pick ? 'bg-tint text-on-tint' : m.n === suggested ? 'text-tint-text shadow-[inset_0_0_0_2px_var(--tint)]' : `${desk ? 'bg-cell card-edge' : 'bg-cell2'} text-label2`}`}>
                {m.n}
              </span>
              <span className={`min-w-0 flex-1 py-2 text-body ${m.n === pick ? 'font-semibold' : ''}`}>{m.title}</span>
              {m.n === suggested && <Ear size={18} className="shrink-0 text-tint-text" aria-label="what your chords suggest" />}
              {m.n === pick && <Check size={20} weight="bold" className="shrink-0 text-tint" aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
    </Overlay>
  );
}
