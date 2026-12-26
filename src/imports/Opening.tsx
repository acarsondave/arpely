import { type ReactNode, useEffect, useState } from 'react';
import { FolderSimple, Mouse, Zip } from '../ui/aiIcons';
import { ArrowRight } from '../ui/icons';
import { Logo } from '../ui/Logo';
import { type Device, opensByControlClick } from './device';
import { Desk } from './Laptop';

/* What the computer shows the first time it opens an app without a paid certificate, drawn. It must never pass for the real thing,
   or people press the drawing and wait: no button has the app's colour, the windows are flat and lie askew, and a drawn mouse is
   already on the one to press. */

/** `word`: the mouse keeps clear of the letters. Under an icon there is a name to keep clear of instead. */
const Press = ({ word = false, children }: { word?: boolean; children: ReactNode }) => (
  <span className="relative w-fit">
    {children}
    <Mouse size={30} weight="fill" className={`journey-mouse absolute text-label ${word ? 'top-3/4 left-4/5' : 'top-3/5 left-3/4'}`} />
  </span>
);
/** A button in a drawn window. `press`: the one to look for. */
const Key = ({ press = false, children }: { press?: boolean; children: ReactNode }) => {
  const key = <span className={`block rounded-lg border px-2 py-0.5 text-caption font-semibold whitespace-nowrap ${press ? 'border-label text-label' : 'border-sep text-label2'}`}>{children}</span>;
  return press ? <Press word>{key}</Press> : key;
};
const To = () => <ArrowRight size={14} weight="bold" className="shrink-0 text-tint" />;
const Lines = () => <span className="grid w-full gap-1.5">{['w-full', 'w-3/5'].map((w) => <span key={w} className={`h-1.5 rounded-full bg-cell2 ${w}`} />)}</span>;
const Window = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <span className={`flex size-full -rotate-3 flex-col justify-between rounded-xl p-3 text-caption leading-tight font-semibold ${className || 'bg-cell'}`}>{children}</span>
);
const Blue = ({ children }: { children: ReactNode }) => <Window className="bg-(--windows-warning) text-(--on-video)">Windows protected your PC{children}</Window>;
const Asked = ({ children }: { children: ReactNode }) => (
  <Window>
    <span className="flex items-center gap-2.5"><Logo size={32} /><Lines /></span>
    <span className="flex justify-end gap-2">{children}</span>
  </Window>
);
const App = ({ name }: { name: string }) => (
  <span className="grid justify-items-center gap-1.5 text-caption font-semibold"><Press><Logo size={48} /></Press>{name}</span>
);

/** `hear`: what only the drawing says, for someone who can't see it. */
type Step = { say: string; hear?: string; draw: ReactNode };
const STEPS: Record<'windows' | 'mac' | 'macTo14' | 'linux', readonly Step[]> = {
  windows: [
    { say: 'Open the download', draw: <App name="Arpely-Helper.exe" /> },
    { say: 'Press More info', draw: <Blue><Press word><span className="underline underline-offset-2">More info</span></Press></Blue> },
    { say: 'Press Run anyway', draw: <Blue><span className="self-end"><Press word><span className="block rounded-micro border border-(--on-video) px-2 py-0.5">Run anyway</span></Press></span></Blue> },
    { say: 'Press Finish', draw: <Asked><Key press>Finish</Key></Asked> },
  ],
  mac: [
    { say: 'Open the zip, drag to Applications', draw: <span className="flex w-full max-w-44 items-center justify-between"><Zip size={36} className="text-label2" /><To /><Logo size={36} /><To /><FolderSimple size={36} className="text-label2" /></span> },
    { say: 'Open it, press Done', hear: 'Not Move to Trash.', draw: <Asked><Key press>Done</Key></Asked> },
    { say: 'In System Settings, Open Anyway', hear: 'It is under Privacy & Security, beside “Arpely Helper was blocked”.', draw: <Window><span className="flex items-center gap-2"><Logo size={28} />Privacy & Security</span><span className="self-end"><Key press>Open Anyway</Key></span></Window> },
    { say: 'Open Anyway again', hear: 'Your Mac may also ask for its password.', draw: <Asked><Key press>Open Anyway</Key></Asked> },
  ],
  macTo14: [
    { say: 'Open the zip', draw: <Press word><Zip size={56} className="text-label2" /></Press> },
    { say: 'Drag to Applications', draw: <span className="flex items-center gap-2.5"><Logo size={48} /><ArrowRight size={20} weight="bold" className="text-tint" /><FolderSimple size={48} className="text-label2" /></span> },
    { say: 'Control-click it, press Open', draw: <span className="flex items-start gap-1.5"><Logo size={48} /><span className="mt-5 grid w-20 gap-2 rounded-lg bg-cell p-2 text-caption font-semibold"><Press word>Open</Press><Lines /></span></span> },
    { say: 'Press Open', draw: <Asked><Key press>Open</Key></Asked> },
  ],
  linux: [
    { say: 'In its Properties, turn this on', hear: 'Executable as program.', draw: <Window>Executable as program<span className="self-end"><Press><span className="flex h-6 w-10 justify-end rounded-full bg-label2 p-0.5"><span className="size-5 rounded-full bg-cell" /></span></Press></span></Window> },
    { say: 'Open it', draw: <App name="Arpely-Helper" /> },
  ],
};

/** Whose warning it is. Linux has none. */
const WARNS = { windows: 'Windows', mac: 'macOS', linux: null } as const;
export function Opening({ on }: { on: Device }) {
  const [to14, setTo14] = useState(false);
  useEffect(() => {
    let here = true;
    if (on === 'mac') void opensByControlClick().then((is) => here && setTo14(is));
    return () => void (here = false);
  }, [on]);
  if (on === 'phone' || on === 'other') return null;
  return (
    <>
      {WARNS[on] && <p className="mb-3 text-center text-subhead text-balance text-label2">{WARNS[on]} warns about unknown makers</p>}
      <ol className="grid gap-x-3 gap-y-5 narrow:grid-cols-2">
        {STEPS[on === 'mac' && to14 ? 'macTo14' : on].map(({ say, hear, draw }, i) => (
          <li key={say} className="min-w-0">
            <span aria-hidden className="grid h-32 cursor-default place-items-center rounded-card bg-cell2 p-3.5 select-none">{draw}</span>
            <span className="mt-2 flex gap-2 px-1 text-subhead leading-snug font-semibold"><span className="num text-tint-text" aria-hidden>{i + 1}</span>{say}{hear && <span className="sr-only">{`. ${hear}`}</span>}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** The helper's own window, asking about this browser: small, in front of the browser it asks about. */
export const Allow = ({ browser }: { browser: string }) => (
  <>
    <p className="mb-3 text-center text-subhead text-balance">Look on top of your other windows<span className="sr-only">{`. One asks: Let Arpely in ${browser} use this helper? Press Allow there.`}</span></p>
    <Desk>
      <span className="absolute inset-x-[6%] top-[8%] bottom-0 grid content-start gap-2 rounded-t-lg bg-canvas p-2">
        <span className="flex gap-1">{[1, 2, 3].map((dot) => <span key={dot} className="size-1.5 rounded-full bg-label3-graphic" />)}</span>
        <Lines />
      </span>
      <span className="absolute right-[10%] bottom-[14%] grid w-56 max-w-4/5 -rotate-2 gap-2.5 rounded-xl bg-cell p-3">
        <span className="flex items-center gap-2.5 text-caption leading-snug font-semibold"><Logo size={32} />Let Arpely in {browser} use this helper?</span>
        <span className="flex justify-end gap-2"><Key>Don’t allow</Key><Key press>Allow</Key></span>
      </span>
    </Desk>
  </>
);
