import { useEffect, useState, type ReactNode } from 'react';
import { Button, buttonClass } from '../ui/Button';
import { ErrLine } from '../ui/ErrLine';
import { CircleNotch, MonitorDown } from '../ui/icons';
import { browserName, device, downloads, OPENING } from './device';
import { connect, useHelper } from './helper';
import { HowItWorks } from './Introduction';

const LOOK_MS = 2000;
type Files = Awaited<ReturnType<typeof downloads>>;

/** Download, open, allow. The helper is found by itself once it is open, so there is no "I've installed it" to press. `onHow` for someone who may not know yet what it is. */
export function GetHelper({ onHow }: { onHow?: () => void }) {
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
            {on !== 'phone' && on !== 'other' && OPENING[on].map((step) => <li key={step}>{step}</li>)}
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
      <p className="mt-1 text-subhead leading-snug text-label2">It turns your lessons into songs, here on this computer.</p>
      {onHow && <HowItWorks onClick={onHow} />}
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
