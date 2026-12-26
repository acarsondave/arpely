import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { Overlay } from '../ui/parts';
import { ChooseAi } from './ChooseAi';
import { useHelper } from './helper';
import { CopyLinks, Introduction, useKept } from './Introduction';
import { connected, known, remember } from './link';
import { Steps } from './Steps';
import { whereToImport } from './where';

/** What importing is, then how to set it up. The link that brought the person here is already safe behind this. */
export function Setup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { reach, said } = useHelper();
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  // Once met, a moment without an answer doesn't take the choices away, with a key half typed.
  const [met, setMet] = useState(false);
  const now = open && (reach === 'ready' || (met && reach === 'absent')) && !!said;
  if (now !== met) setMet(now);
  /** What was asked for since this opened. Until then the introduction comes first, once. */
  const [asked, setAsked] = useState<'introduction' | 'steps' | null>(null);
  if (!open && asked) setAsked(null);
  const { introduced, pairing } = known();
  const { links } = useKept();
  const here = whereToImport() === 'here';
  const steps = here && (now || connected() || (asked ? asked === 'steps' : !!(introduced || pairing)));

  // The button that turned the page leaves with it: the new page starts at its top, and the keyboard goes on from there.
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!asked) return;
    page.current?.scrollIntoView({ block: 'start' });
    if (document.activeElement === document.body) page.current?.closest<HTMLElement>('[role=dialog]')?.focus();
  }, [asked]);
  const start = () => {
    remember({ introduced: true });
    setAsked('steps');
  };
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={steps ? 'Set up importing' : 'From lesson to song'}
      size={steps ? 'sm' : 'md'}
      footer={
        steps ? now && <div ref={setFoot} className="w-full" />
        : here ? <Button className="w-full" onClick={start}>Set it up</Button>
        : links.length > 0 && <CopyLinks links={links} />
      }
    >
      <div ref={page} className="px-6 pb-7">
        {open && (steps ? <Steps onDone={onClose} onHow={() => setAsked('introduction')} foot={foot} has={now} told={asked === 'steps'} /> : <Introduction />)}
      </div>
    </Overlay>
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
