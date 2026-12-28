import { useEffect, useState, type ReactNode } from 'react';
import { useShortcuts } from '../app/shortcuts';
import { EarRoom } from '../audio/earRoom';
import { EarNeck, type EarDot } from '../drills/earNeck';
import { CountNames, Trail } from '../drills/earPicture';
import { midiAt, questionAt, type Question } from '../ear/notes';
import type { Sound } from '../ear/stage';
import { ArrowRight, SpeakerHigh } from '../ui/icons';
import { useDesktop } from '../ui/media';
import { EndAct } from './drillFoot';
import { EarScreen } from './earScreen';
import { Act, Actions } from './frame';

/* What a root and a fifth are, in three pictures: before the first step, and again from the setup. */

const C = questionAt('P5', { string: 5, fret: 3 });
const D = questionAt('P5', { string: 5, fret: 5 });
const dots = (q: Question): EarDot[] => [{ at: q.root, tone: 'root' }, { at: q.next, tone: 'found' }];
const pair = (q: Question, at = 0): Sound[] => [{ midi: q.rootMidi, at, sec: 1 }, { midi: q.nextMidi, at: at + 0.9, sec: 1.2 }];

type PageOf = { say: string; sub: string; picture: ReactNode; notes: Sound[] };
const PAGES: readonly [PageOf, PageOf, PageOf] = [
  { say: 'The root is home', sub: 'Any note can be the root. Here it is C, string 5, fret 3.', picture: <EarNeck dots={dots(C).slice(0, 1)} from={2} />, notes: [{ midi: midiAt(C.root), at: 0, sec: 1.4 }] },
  { say: 'Count names, not frets', sub: 'The root is 1. From C, the 5th is G.', picture: <CountNames />, notes: pair(C) },
  { say: 'One shape that moves', sub: 'Next string, 2 frets up. The same distance every time.', picture: <EarNeck dots={[...dots(C), ...dots(D)]} from={2} />, notes: [...pair(C), ...pair(D, 2.6)] },
];

type AboutProps = { top: ReactNode; /** The last page's button. */ done: string; onDone: () => void; /** Desktop ends a session here; elsewhere the top bar does. */ end?: { coached: boolean; onClick: () => void }; /** Esc, where nothing else on the screen has it. */ onClose?: () => void };

export function EarAbout({ top, done, onDone, end, onClose }: AboutProps) {
  const desk = useDesktop();
  const [at, setAt] = useState<0 | 1 | 2>(0);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [room] = useState(() => new EarRoom(setTrouble));
  useEffect(() => () => room.stop(), [room]);
  const page = PAGES[at];
  const hear = () => void room.play(page.notes);
  const next = () => {
    room.stop();
    if (at === 2) onDone();
    else setAt(at === 0 ? 1 : 2);
  };
  useShortcuts({ r: hear, Enter: next, ...(onClose && { Escape: onClose }) }, { modal: false });
  return (
    <EarScreen
      top={top}
      words={{ say: page.say, sub: page.sub }}
      picture={page.picture}
      ears="none"
      trail={<Trail marks={PAGES.map((_, i) => (i < at ? 'given' : i === at ? 'now' : 'ahead'))} label={`${at + 1} of ${PAGES.length}`} />}
      trouble={trouble}
      acts={
        <Actions>
          <Act icon={<SpeakerHigh size={22} weight="fill" aria-hidden />} label="Hear it" keys="R" onClick={hear} />
          <Act kind="primary" icon={<ArrowRight size={22} weight="bold" aria-hidden />} label={at === 2 ? done : 'Next'} keys="Enter" onClick={next} />
          {desk && end && <EndAct {...end} />}
        </Actions>
      }
    />
  );
}
