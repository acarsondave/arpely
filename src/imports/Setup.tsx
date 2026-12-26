import { useState, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { SrLive } from '../ui/feedback';
import { Overlay } from '../ui/parts';
import { ChooseAi } from './ChooseAi';
import { browserName } from './device';
import { Again, Get } from './Get';
import { useHelper } from './helper';
import { Introduction } from './Introduction';
import { connected, known, remember } from './link';
import { Allow } from './Opening';
import { Open, Stuck, Wait } from './stages';
import { stageOf, useDownloads, useHasAi, useLooking, useNewPage, type Looking } from './way';
import { whereToImport } from './where';

const TITLE = { introduction: 'From lesson to song', get: 'Get the helper', update: 'Update the helper', open: 'Open the helper', allow: 'Allow it in the helper', stuck: 'Almost there', ai: 'Choose your AI' } as const;

/** One thing at a time, from what importing is to a helper that is ready. The link that brought the person here is already safe behind this. */
export function Setup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const helper = useHelper();
  const { reach, said, pairing } = helper;
  const files = useDownloads();
  const [looking, setLook] = useLooking(open, helper);
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  // Once met, a moment without an answer doesn't take the choices away, with a key half typed.
  const [met, setMet] = useState(false);
  const ready = open && (reach === 'ready' || (met && reach === 'absent')) && !!said;
  if (ready !== met) setMet(ready);
  const here = whereToImport() === 'here';
  const { introduced, pairing: asked } = known();
  const stage = stageOf({ here, ready, reach, pairing, looking, begun: !!(introduced || asked), before: connected() });
  const hasAi = useHasAi(ready ? said : null, onClose);
  const page = useNewPage(stage);
  const look = (how: Looking) => {
    remember({ introduced: true });
    setLook(how);
  };
  const footer: Record<typeof stage, ReactNode> = {
    introduction: here && <Get files={files} onLook={look} name />,
    get: <Get files={files} onLook={look} />,
    update: <Get files={files} onLook={look} again />,
    open: looking === 'no' ? <Button className="w-full" onClick={() => look('installed')}>I opened it</Button> : <Wait>Waiting for the helper</Wait>,
    allow: <Wait>Waiting for your answer</Wait>,
    stuck: null,
    ai: ready && <div ref={setFoot} className="w-full" />,
  };
  const shown = open && {
    introduction: () => <Introduction />,
    get: () => <Again />,
    update: () => <><Again /><p className="pt-3 text-center text-callout text-label2">Your list waits.</p></>,
    open: () => <Open looking={looking} files={files} onLook={look} />,
    allow: () => <Allow browser={browserName()} />,
    stuck: () => <Stuck helper={helper} onAgain={() => look('installed')} />,
    ai: () => hasAi === false && <ChooseAi onDone={onClose} foot={foot} />,
  }[stage]();
  return (
    <Overlay open={open} onClose={onClose} title={TITLE[stage]} size={stage === 'ai' || stage === 'allow' || stage === 'stuck' ? 'sm' : 'md'} footer={footer[stage] && <div key={stage} className="w-full">{footer[stage]}</div>}>
      {/* relative: text for screen readers alone would otherwise stretch the sheet itself, and its title could scroll away. */}
      <div ref={page} key={stage} className="relative px-2 pt-1 pb-6 lg:px-6">
        <SrLive>{stage === 'introduction' ? '' : TITLE[stage]}</SrLive>
        {shown}
      </div>
    </Overlay>
  );
}
