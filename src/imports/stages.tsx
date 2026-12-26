import type { ReactNode } from 'react';
import { Button } from '../ui/Button';
import { ErrLine } from '../ui/ErrLine';
import { CircleNotch } from '../ui/icons';
import { browserName, device, OPEN_HELPER } from './device';
import { Again } from './Get';
import type { HelperView } from './helper';
import { Opening } from './Opening';
import type { Files, Looking } from './way';

export const Wait = ({ children }: { children: ReactNode }) => (
  <p role="status" className="flex min-h-11 items-center justify-center gap-2.5 text-callout font-semibold">
    <CircleNotch size={20} weight="bold" className="shrink-0 animate-spin text-tint motion-reduce:animate-none" aria-hidden />
    {children}
  </p>
);

const QUIET = 'press inline-flex min-h-11 items-center px-4 text-subhead font-semibold text-tint-text';
/** The system's warning and the way past it, or, for a helper that is there already, the button that starts it. */
export function Open({ looking, files, onLook }: { looking: Looking; files: Files; onLook: (how: Looking) => void }) {
  const installed = looking === 'installed';
  return (
    <>
      {installed ? <Again /> : <Opening on={device()} />}
      {installed && <Button kind="tonal" className="w-full" onClick={() => (location.href = OPEN_HELPER)}>Open Arpely Helper</Button>}
      <p className="mt-4 text-center text-subhead text-label2">If {browserName()} asks about this device, press Allow</p>
      <p className="flex flex-wrap justify-center">
        {files.map((f) => <a key={f.href} href={f.href} download onClick={() => onLook('downloaded')} className={QUIET}>{files.length > 1 ? f.label : installed ? 'Download it' : 'Download again'}</a>)}
      </p>
    </>
  );
}

const PAIRING = { refused: 'The helper was told no.', expired: 'Nobody pressed Allow in time.', failed: 'Close the helper and open it again.', busy: 'The helper is asking about another browser. Answer that first.' } as const;
export function Stuck({ helper: { reach, pairing }, onAgain }: { helper: HelperView; onAgain: () => void }) {
  const button = (label: string, onClick: () => void) => <Button size="desk" kind="plain" className="shrink-0" onClick={onClick}>{label}</Button>;
  if (reach === 'blocked') return <ErrLine action={button('Check again', onAgain)}>Your browser blocks the helper. Left of the web address, allow “Apps on this device”.</ErrLine>;
  if (reach === 'ahead') return <ErrLine tone="warn" action={button('Reload', () => location.reload())}>Arpely needs a reload.</ErrLine>;
  return <ErrLine tone="warn" action={button('Ask again', onAgain)}>{PAIRING[pairing as keyof typeof PAIRING]}</ErrLine>;
}
