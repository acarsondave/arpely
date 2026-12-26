import { useState } from 'react';
import { useAccount } from '../account/session';
import { useImports } from '../plan/importList';
import { Button } from '../ui/Button';
import { CaretRight, CheckCircle, Copy, Sparkle } from '../ui/icons';
import { Example } from './Example';
import { SignIn } from './SignIn';
import { Thumb } from './Thumb';
import { videoIn } from './links';
import { whereToImport } from './where';

/* What importing is, before anything is downloaded. The picture says it; the words are only what a picture can't. */

const useKept = () => [...(useImports()?.values() ?? [])].filter((r) => !r.ended);
/** The lessons pasted here so far, seen to be safe. */
function Kept() {
  const kept = useKept();
  const [first] = kept;
  if (!first) return null;
  return (
    <p className="mt-3 flex items-center justify-center gap-2.5 text-subhead font-semibold">
      <Thumb video={first.video?.id ?? videoIn(first.link)} small />
      {kept.length > 1 ? `${kept.length} lessons saved` : 'Saved'}
      <CheckCircle size={22} weight="fill" className="shrink-0 text-ok" aria-hidden />
    </p>
  );
}

const ELSEWHERE = {
  computer: { title: 'Your computer does the work', note: 'It needs a free app and an AI.' },
  browser: { title: 'Not in Safari', note: 'Open Arpely in Chrome, Edge or Firefox' },
} as const;

export function Introduction() {
  const where = whereToImport();
  const links = useKept().map((r) => r.link);
  const signedOut = useAccount().status === 'signedout';
  return (
    <>
      <Example away={where === 'computer'} />
      {where !== 'here' && (
        <div className="mt-4 text-center">
          <h3 className="text-title3 font-bold text-balance">{ELSEWHERE[where].title}</h3>
          <p className="mt-0.5 text-callout text-balance text-label2">{where === 'computer' && `${signedOut ? 'Sign in, then open' : 'Open'} Arpely there. `}{ELSEWHERE[where].note}</p>
        </div>
      )}
      {where === 'computer' && signedOut ? (
        <div className="mt-4"><SignIn>Sign in</SignIn></div>
      ) : where === 'browser' && links.length > 0 ? (
        <CopyLinks links={links} />
      ) : (
        <Kept />
      )}
    </>
  );
}

/** The way back to the picture, where nothing leads to it by itself. */
export const HowItWorks = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="press flex min-h-14 w-full items-center gap-3 rounded-panel bg-cell px-4 text-callout font-semibold card-edge">
    <Sparkle size={22} className="text-tint" aria-hidden />
    How it works
    <CaretRight size={18} weight="bold" className="ml-auto text-label2" aria-hidden />
  </button>
);

/** How the links pasted here get to a browser on this computer that can import them. */
function CopyLinks({ links }: { links: readonly string[] }) {
  const [copied, setCopied] = useState<'no' | 'yes' | 'refused'>('no');
  const copy = () => navigator.clipboard.writeText(links.join('\n')).then(() => setCopied('yes'), () => setCopied('refused'));
  return (
    <div className="mt-3">
      <Button className="w-full" onClick={() => void copy()}>
        <Copy size={18} aria-hidden />
        {copied === 'yes' ? 'Copied' : links.length === 1 ? 'Copy my link' : `Copy my ${links.length} links`}
      </Button>
      {copied === 'refused' && <p role="alert" className="mt-2.5 px-2 text-footnote break-all">This browser did not allow copying. {links.join(' ')}</p>}
    </div>
  );
}
