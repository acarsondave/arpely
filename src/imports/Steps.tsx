import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Check } from '../ui/icons';
import { ChooseAi } from './ChooseAi';
import { GetHelper } from './GetHelper';
import { useHelper } from './helper';
import { useKept } from './Introduction';
import { connected } from './link';

const Part = ({ n, title, done, head, children }: { n: number; title: string; done: boolean; head?: RefObject<HTMLHeadingElement | null>; children?: ReactNode }) => (
  <li className="flex gap-3.5">
    <span className={`num grid size-7 shrink-0 place-items-center rounded-full text-footnote font-semibold ${done ? 'bg-ok-bg text-ok' : 'bg-cell2 text-label'}`}>{done ? <Check size={16} weight="bold" aria-label="Done" /> : n}</span>
    <div className="min-w-0 flex-1 pt-0.5">
      <h3 ref={head} tabIndex={-1} className={`text-body font-semibold ${done ? 'text-label2' : ''}`}>{title}</h3>
      {children}
    </div>
  </li>
);

/** Two things, once. `told`: the introduction was just read, and it already said the lessons are kept. */
export function Steps({ onDone, onHow, foot, has, told }: { onDone: () => void; onHow: () => void; foot: HTMLElement | null; has: boolean; told: boolean }) {
  const { reach, said, pairing } = useHelper();
  const { said: kept } = useKept();
  // A step's button leaves with what it did. Whoever pressed it by keyboard goes on at the step that is open now.
  const step = useRef<HTMLHeadingElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    const at = document.activeElement;
    // Also from the heading of the step that is now done.
    if (opened.current && (at === document.body || (at?.matches('h3') && at.closest('ol') === step.current?.closest('ol')))) step.current?.focus();
    opened.current = true;
  }, [has, reach, pairing]);
  // What the helper had when it was found: it keeps the AI chosen before, in this browser or another. One whose sign-in was left halfway is still to be chosen.
  const [had, setHad] = useState<boolean | null>(null);
  if (has && said && had === null) setHad(!!said.state.ai.choice && said.state.ai.state !== 'signin');
  const whole = has && had === true;
  useEffect(() => {
    if (whole) onDone();
  }, [whole, onDone]);
  // Someone who was let in before has done this once already.
  const [before] = useState(connected);
  const intro = [!before && 'Two things, just this once.', !told && kept].filter(Boolean).join(' ');
  return (
    <>
      {intro && <p className="mb-5 text-subhead leading-snug text-label2">{intro}</p>}
      <ol className="grid gap-6">
        <Part n={1} head={has ? undefined : step} title={reach === 'old' ? 'Update the helper' : 'Get the helper'} done={has}>{!has && <GetHelper onHow={before ? undefined : onHow} />}</Part>
        <Part n={2} head={has ? step : undefined} title="Choose your AI" done={whole}>{has && had === false && <ChooseAi onDone={onDone} foot={foot} />}</Part>
      </ol>
    </>
  );
}
