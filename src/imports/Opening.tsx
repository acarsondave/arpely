import type { ReactNode } from 'react';
import { FolderSimple } from '../ui/aiIcons';
import { ArrowRight } from '../ui/icons';
import { Logo } from '../ui/Logo';
import type { Device } from './device';
import { Desk } from './Laptop';

/* What the computer shows the first time it opens an app without a paid certificate, drawn, with the button to press ringed. */

/** A button in a drawn window. `press`: the one to look for. `ours`: in the helper's own window, where it really is this colour. */
const Key = ({ press = false, ours = false, children }: { press?: boolean; ours?: boolean; children: ReactNode }) => (
  <span className={`rounded-lg px-2.5 py-1 text-caption font-semibold whitespace-nowrap ${ours ? 'bg-tint text-on-tint' : press ? 'bg-cell2 text-label' : 'bg-cell2 text-label2'} ${press ? 'ring-3 ring-tint' : ''}`}>{children}</span>
);
const Lines = () => <span className="grid w-full gap-1.5">{['w-full', 'w-3/5'].map((w) => <span key={w} className={`h-1.5 rounded-full bg-cell2 ${w}`} />)}</span>;
const Window = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <span className={`flex size-full flex-col justify-between overflow-hidden rounded-xl p-3 text-caption leading-tight font-semibold shadow-window ${className || 'bg-cell'}`}>{children}</span>
);
const Blue = ({ children }: { children: ReactNode }) => <Window className="bg-(--windows-warning) text-(--on-video)">Windows protected your PC{children}</Window>;
const Asked = ({ children }: { children: ReactNode }) => (
  <Window>
    <span className="flex items-center gap-2.5"><Logo size={32} /><Lines /></span>
    <span className="flex justify-end gap-2">{children}</span>
  </Window>
);
const App = ({ name }: { name: string }) => (
  <span className="grid justify-items-center gap-1.5 text-caption font-semibold"><Logo size={48} />{name}</span>
);

type Step = { say: string; draw: ReactNode };
const STEPS: Record<'windows' | 'mac' | 'linux', readonly Step[]> = {
  windows: [
    { say: 'Open the download', draw: <App name="Arpely-Helper.exe" /> },
    { say: 'Press More info', draw: <Blue><span className="mb-1 ml-1 w-fit rounded-micro underline outline-3 outline-offset-4 outline-(--on-video)">More info</span></Blue> },
    { say: 'Press Run anyway', draw: <Blue><span className="mr-1 mb-1 w-fit self-end rounded-micro bg-(--on-video)/20 px-2 py-0.5 outline-3 outline-offset-2 outline-(--on-video)">Run anyway</span></Blue> },
    { say: 'Press Finish', draw: <Asked><Key press>Finish</Key></Asked> },
  ],
  mac: [
    { say: 'Drag it to Applications', draw: <span className="flex items-center gap-2.5"><Logo size={48} /><ArrowRight size={20} weight="bold" className="text-tint" /><FolderSimple size={48} className="text-label2" /></span> },
    { say: 'Open it, press Done', draw: <Asked><Key>Move to Trash</Key><Key press>Done</Key></Asked> },
    { say: 'In System Settings, press Open Anyway', draw: <Window>Privacy & Security<span className="flex items-center justify-between gap-1.5"><Logo size={28} /><Key press>Open Anyway</Key></span></Window> },
    { say: 'Press Open', draw: <Asked><Key press>Open</Key></Asked> },
  ],
  linux: [
    { say: 'In its Properties, turn this on', draw: <Window>Executable as program<span className="flex h-6 w-10 justify-end self-end rounded-full bg-tint p-0.5 ring-3 ring-tint-bg"><span className="size-5 rounded-full bg-(--knob)" /></span></Window> },
    { say: 'Open it', draw: <App name="Arpely-Helper" /> },
  ],
};

/** Whose warning it is. Linux has none. */
const WARNS = { windows: 'Windows', mac: 'macOS', linux: null } as const;
export function Opening({ on }: { on: Device }) {
  if (on === 'phone' || on === 'other') return null;
  return (
    <>
      {WARNS[on] && <p className="mb-3 text-center text-subhead text-balance text-label2">{WARNS[on]} warns about makers it doesn’t know</p>}
      <ol className="grid grid-cols-2 gap-x-3 gap-y-5">
        {STEPS[on].map(({ say, draw }, i) => (
          <li key={say} className="min-w-0">
            <span aria-hidden className="grid h-32 place-items-center rounded-card bg-cell2 p-2.5">{draw}</span>
            <span className="mt-2 flex gap-2 px-1 text-subhead leading-snug font-semibold"><span className="num text-tint-text" aria-hidden>{i + 1}</span>{say}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** The helper's own window, asking about this browser, where it comes up. */
export const Allow = ({ browser }: { browser: string }) => (
  <>
    <p className="mb-3 text-center text-subhead text-balance">Look on top of your other windows</p>
    <Desk>
    <span className="grid w-full max-w-60 gap-2.5 rounded-xl bg-cell p-3 shadow-window">
      <span className="flex items-center gap-2.5 text-caption leading-snug font-semibold"><Logo size={32} />Let Arpely in {browser} use this helper?</span>
      <span className="flex justify-end gap-2"><Key>Don’t allow</Key><Key ours>Allow</Key></span>
    </span>
    </Desk>
  </>
);
