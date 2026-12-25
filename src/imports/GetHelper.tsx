import { useEffect, useState, type ReactNode } from 'react';
import { useAccount } from '../account/session';
import { useImports } from '../plan/importList';
import { Button, buttonClass } from '../ui/Button';
import { ErrLine } from '../ui/ErrLine';
import { CircleNotch, Copy, MonitorDown } from '../ui/icons';
import { browserName, device, downloads, OPENING } from './device';
import { connect, useHelper } from './helper';

/** Importing can't happen in this browser, but the link pasted here can be used where it does. */
function Elsewhere({ children }: { children: ReactNode }) {
  const signedIn = useAccount().status === 'signedin';
  const [copied, setCopied] = useState<'no' | 'yes' | 'refused'>('no');
  const links = [...(useImports()?.values() ?? [])].filter((r) => !r.ended).map((r) => r.link);
  const copy = () => navigator.clipboard.writeText(links.join('\n')).then(() => setCopied('yes'), () => setCopied('refused'));
  return (
    <>
      <ErrLine tone="warn" className="mt-3">{children}</ErrLine>
      {links.length > 0 && (
        <>
          <p className="mt-2.5 text-subhead leading-snug text-label2">{signedIn ? 'You are signed in, so your list will be there.' : `Take your ${links.length === 1 ? 'link' : 'list'} with you, or sign in and it will be there.`}</p>
          <Button size="desk" kind="tonal" className="mt-3" onClick={() => void copy()}>
            <Copy size={17} aria-hidden />
            {copied === 'yes' ? 'Copied' : links.length === 1 ? 'Copy my link' : `Copy my ${links.length} links`}
          </Button>
          {copied === 'refused' && <p role="alert" className="mt-2.5 text-footnote break-all">This browser did not allow copying. {links.join(' ')}</p>}
        </>
      )}
    </>
  );
}

const LOOK_MS = 2000;
type Files = Awaited<ReturnType<typeof downloads>>;

/** Download, open, allow. The helper is found by itself once it is open, so there is no "I've installed it" to press. */
export function GetHelper() {
  const { reach, pairing } = useHelper();
  const [files, setFiles] = useState<Files>([]);
  // Nothing on this computer is asked for before a press: the browser puts its own question to the person when it is.
  const [looking, setLooking] = useState<'no' | 'downloaded' | 'installed'>(pairing === 'waiting' ? 'installed' : 'no');
  const on = device();
  const browser = browserName();
  useEffect(() => {
    let here = true;
    void downloads().then((f) => here && setFiles(f));
    return () => void (here = false);
  }, []);
  const notYet = looking !== 'no' && pairing === 'no' && (reach === 'absent' || reach === 'unknown' || reach === 'old' || reach === 'unpaired');
  useEffect(() => {
    if (!notYet) return;
    const t = setTimeout(() => void connect(browser), LOOK_MS);
    return () => clearTimeout(t);
  }, [notYet, browser]);

  const look = (how: 'downloaded' | 'installed') => {
    setLooking(how);
    void connect(browser);
  };
  const again = <Button size="desk" kind="plain" className="shrink-0" onClick={() => look('installed')}>Ask again</Button>;

  if (reach === 'unsupported' || browser === 'Safari') return <Elsewhere>Safari does not let Arpely talk to the helper. Open Arpely in Chrome, Edge or Firefox on this computer.</Elsewhere>;
  if (on === 'other' || on === 'phone') return <Elsewhere>Importing needs a Windows, Mac or Linux computer. Everything else in Arpely works here.</Elsewhere>;
  if (reach === 'blocked') {
    return (
      <>
        <ErrLine className="mt-3" action={<Button size="desk" kind="plain" className="shrink-0" onClick={() => look('installed')}>Check again</Button>}>The browser is not letting Arpely reach the helper.</ErrLine>
        <p className="mt-2.5 text-subhead leading-snug text-label2">Open the menu left of the web address, and allow “Apps on this device”.</p>
      </>
    );
  }
  if (reach === 'ahead') return <ErrLine tone="warn" className="mt-3" action={<Button size="desk" kind="plain" className="shrink-0" onClick={() => location.reload()}>Reload</Button>}>Arpely needs a reload to match the helper.</ErrLine>;
  if (pairing === 'waiting') return <Wait>Press Allow in the helper’s window</Wait>;
  if (pairing === 'refused') return <ErrLine tone="warn" className="mt-3" action={again}>The helper was told not to let this browser in.</ErrLine>;
  if (pairing === 'expired') return <ErrLine tone="warn" className="mt-3" action={again}>Nobody answered in the helper’s window.</ErrLine>;
  if (pairing === 'failed') return <ErrLine tone="warn" className="mt-3" action={again}>The helper’s answer made no sense. Close it and open it again first.</ErrLine>;
  if (pairing === 'busy') return <ErrLine tone="warn" className="mt-3" action={again}>The helper is still asking about another browser. Answer that first.</ErrLine>;

  const links = (kind: 'primary' | 'line', label: (f: Files[number]) => string) =>
    files.map((f) => (
      <a key={f.href} href={f.href} download onClick={() => look('downloaded')} className={`${buttonClass(kind, false, kind === 'line' ? 'desk' : 'md')} w-full`}>
        {kind === 'primary' && <MonitorDown size={20} aria-hidden />}
        {label(f)}
      </a>
    ));
  if (reach === 'old') {
    return (
      <>
        <p className="mt-1 text-subhead leading-snug text-label2">The helper on this computer is too old for this Arpely. Your list waits, and carries on after.</p>
        <div className="mt-3.5 grid gap-2">{links('primary', (f) => `Get the new one (${f.megabytes} MB)`)}</div>
      </>
    );
  }
  if (looking !== 'no') {
    return (
      <>
        {looking === 'downloaded' && (
          <ol className="mt-1.5 list-decimal pl-5 text-subhead leading-relaxed">
            {OPENING[on].map((step) => <li key={step}>{step}</li>)}
          </ol>
        )}
        <p className="mt-2 text-subhead leading-snug text-label2">If the browser asks to reach apps on this device, allow it: that is how Arpely talks to the helper.</p>
        <Wait>Waiting for the helper to open</Wait>
        <div className="grid gap-2">{links('line', () => (looking === 'downloaded' ? 'Download it again' : 'Download the helper'))}</div>
      </>
    );
  }
  return (
    <>
      <p className="mt-1 text-subhead leading-snug text-label2">A free app that watches and listens to lessons for you. The video stays on this computer and is deleted once the song is ready.</p>
      <div className="mt-3.5 grid gap-2">{links('primary', (f) => `${files.length > 1 ? f.label : 'Download'} (${f.megabytes} MB)`)}</div>
      {files.length > 1 && <p className="mt-2 text-footnote leading-snug text-label2">Not sure? Open the Apple menu, then About This Mac. The chip is named there.</p>}
      <Button size="desk" kind="line" className="mt-2 w-full" onClick={() => look('installed')}>I have it already</Button>
    </>
  );
}

const Wait = ({ children }: { children: ReactNode }) => (
  <p role="status" className="my-1.5 flex min-h-11 items-center gap-2.5 text-subhead font-medium">
    <CircleNotch size={18} weight="bold" className="shrink-0 animate-spin text-tint motion-reduce:animate-none" aria-hidden />
    {children}
  </p>
);
