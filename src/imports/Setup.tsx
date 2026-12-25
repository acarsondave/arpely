import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useImports } from '../plan/importList';
import { Check } from '../ui/icons';
import { Overlay } from '../ui/parts';
import { ChooseAi } from './ChooseAi';
import { browserName, device } from './device';
import { GetHelper } from './GetHelper';
import { useHelper } from './helper';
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

/** Two things, once. The link that brought the person here is already safe behind this. */
export function Setup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { reach, said } = useHelper();
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  // Once met, a moment without an answer doesn't take the choices away, with a key half typed.
  const [met, setMet] = useState(false);
  const now = open && (reach === 'ready' || (met && reach === 'absent')) && !!said;
  if (now !== met) setMet(now);
  return (
    <Overlay open={open} onClose={onClose} title="Set up importing" size="sm" footer={now && <div ref={setFoot} className="w-full" />}>
      {open && <Steps onDone={onClose} foot={foot} has={now} />}
    </Overlay>
  );
}

function Steps({ onDone, foot, has }: { onDone: () => void; foot: HTMLElement | null; has: boolean }) {
  const { reach, said, pairing } = useHelper();
  const kept = [...(useImports()?.values() ?? [])].filter((r) => !r.ended);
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
  const [first] = kept;
  const many = kept.length > 1;
  const names = many ? `Your ${kept.length} lessons are kept` : first && `${first.video ? `“${first.video.title}”` : 'Your link'} is kept`;
  const here = !['other', 'phone'].includes(device()) && reach !== 'unsupported' && browserName() !== 'Safari';
  // Someone who was let in before has done this once already.
  const [before] = useState(connected);
  const intro = [here && !before && 'Two things, just this once.', names && (here ? `${names} and ${many ? 'start' : 'starts'} right after.` : `${names}.`)].filter(Boolean).join(' ');
  return (
    <div className="px-6 pb-7">
      {intro && <p className="mb-5 text-subhead leading-snug text-label2">{intro}</p>}
      <ol className="grid gap-6">
        <Part n={1} head={has ? undefined : step} title={reach === 'old' ? 'Update the helper' : 'Get the helper'} done={has}>{!has && <GetHelper />}</Part>
        <Part n={2} head={has ? step : undefined} title="Choose your AI" done={whole}>{has && had === false && <ChooseAi onDone={onDone} foot={foot} />}</Part>
      </ol>
    </div>
  );
}

/** Another AI than the one chosen at setup, or the same one connected again. */
export function ChangeAi({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  return (
    <Overlay open={open} onClose={onClose} title="Choose your AI" size="sm" footer={<div ref={setFoot} className="w-full" />}>
      <div className="px-6 pb-7">{open && <ChooseAi onDone={onClose} foot={foot} />}</div>
    </Overlay>
  );
}
