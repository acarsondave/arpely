import { useEffect, useState, type ReactNode } from 'react';
import { useAccount } from '../account/session';
import { useImports } from '../plan/importList';
import { Button } from '../ui/Button';
import { AppWindow, ArrowSquareOut, CaretRight, Copy, MonitorDown, Sparkle, WarningCircle, type Icon } from '../ui/icons';
import { device, downloads, onPhone } from './device';
import { Example } from './Example';
import { whereToImport } from './where';

/* What importing is, before anything is downloaded: what comes out, why it takes an app and an AI, and what they ask for. */

const CODE = 'https://github.com/acarsondave/arpely-helper';

/** The links pasted here so far, and that they are safe. */
export function useKept(): { links: string[]; said: string } {
  const kept = [...(useImports()?.values() ?? [])].filter((r) => !r.ended);
  const [first] = kept;
  const many = kept.length > 1;
  const names = many ? `Your ${kept.length} lessons are kept` : first && `${first.video ? `“${first.video.title}”` : 'Your link'} is kept`;
  return { links: kept.map((r) => r.link), said: !names ? '' : whereToImport() === 'here' ? `${names} and ${many ? 'start' : 'starts'} right after setup.` : `${names}.` };
}

export const HowItWorks = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="press flex min-h-11 items-center gap-1 text-subhead font-semibold text-tint-text">
    How it works
    <CaretRight size={14} weight="bold" aria-hidden />
  </button>
);

/** For someone who hasn't set it up: that there is something to set up, and where to read what. */
export const FirstTime = ({ onHow }: { onHow: () => void }) => (
  <div className="mt-2 px-1">
    <p className="text-subhead leading-snug text-label2">{onPhone() ? 'First time? Your computer needs a free app and an AI.' : 'The first time, you also install a free app and connect an AI. There is a free one.'}</p>
    <HowItWorks onClick={onHow} />
  </div>
);

const Need = ({ icon: Glyph, title, children }: { icon: Icon; title: string; children: ReactNode }) => (
  <li className="flex gap-3.5">
    <Glyph size={22} className="mt-0.5 shrink-0 text-label2" aria-hidden />
    <div className="min-w-0 flex-1">
      <h3 className="text-callout font-semibold">{title}</h3>
      <div className="mt-0.5 text-subhead leading-snug text-label2">{children}</div>
    </div>
  </li>
);

/** Who warns about an app without a paid certificate. Linux doesn't. */
const WARNS = { windows: 'Windows warns', mac: 'macOS warns', linux: null, phone: 'Windows and macOS warn', other: 'Windows and macOS warn' } as const;

export function Introduction() {
  const { said, links } = useKept();
  const [size, setSize] = useState('');
  useEffect(() => {
    let here = true;
    void downloads().then((files) => here && setSize(files.map((f) => f.megabytes).join(' or ')));
    return () => void (here = false);
  }, []);
  const warns = WARNS[device()];
  return (
    <>
      {said && <p className="mb-3 text-subhead leading-snug text-label2">{said}</p>}
      <Example />
      <p className="mt-3.5 text-callout leading-snug">You get the chords and their lengths, the strumming, the capo and the order of the parts. Unsure spots are marked for you to check.</p>
      <ul className="mt-5 grid gap-4">
        {whereToImport() !== 'here' && <Elsewhere links={links} />}
        <Need icon={MonitorDown} title={`Arpely Helper, a free app${size && ` (${size} MB)`}`}>
          A website can’t download the video and listen to it for you. This app does, on your computer, then deletes the video.{' '}
          <a href={CODE} target="_blank" rel="noreferrer" className="inline-flex min-h-6 items-center gap-1 font-semibold text-tint-text">
            See its code
            <ArrowSquareOut size={14} aria-hidden />
          </a>
        </Need>
        <Need icon={Sparkle} title="An AI: free, or one you pay for">
          The AI gets the words spoken, the text on screen and small pictures, never the video. Google’s Gemini is free. A paid ChatGPT or Claude plan works too, or an API key at a few cents a lesson.
        </Need>
        {warns && (
          <Need icon={WarningCircle} title="A warning on first opening">
            {warns} about apps without a paid certificate, like this one. Arpely shows you the way past it.
          </Need>
        )}
      </ul>
    </>
  );
}

/** Importing can't be set up in this browser: where it can, and how the links pasted here get there. */
function Elsewhere({ links }: { links: readonly string[] }) {
  const signedIn = useAccount().status === 'signedin';
  const [title, how] =
    whereToImport() === 'browser'
      ? ['Safari can’t reach the helper', 'Open Arpely in Chrome, Edge or Firefox on this computer.']
      : ['Set it up on your computer', 'Open Arpely on Windows, macOS or Linux, in Chrome, Edge or Firefox.'];
  const next = links.length
    ? signedIn ? 'You are signed in, so your list will be there.' : `Take your ${links.length === 1 ? 'link' : 'list'} with you, or sign in and it will be there.`
    : onPhone() && (signedIn ? 'Lessons you add here are sent there.' : 'Sign in on both, and lessons you add here are sent there.');
  return <Need icon={AppWindow} title={title}>{how} {next}</Need>;
}

export function CopyLinks({ links }: { links: readonly string[] }) {
  const [copied, setCopied] = useState<'no' | 'yes' | 'refused'>('no');
  const copy = () => navigator.clipboard.writeText(links.join('\n')).then(() => setCopied('yes'), () => setCopied('refused'));
  return (
    <div className="w-full">
      <Button kind="tonal" className="w-full" onClick={() => void copy()}>
        <Copy size={18} aria-hidden />
        {copied === 'yes' ? 'Copied' : links.length === 1 ? 'Copy my link' : `Copy my ${links.length} links`}
      </Button>
      {copied === 'refused' && <p role="alert" className="mt-2.5 px-2 text-footnote break-all">This browser did not allow copying. {links.join(' ')}</p>}
    </div>
  );
}
