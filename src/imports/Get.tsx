import { useState } from 'react';
import { Button, buttonClass } from '../ui/Button';
import { MonitorDown } from '../ui/icons';
import { Logo } from '../ui/Logo';
import { Laptop } from './Laptop';
import type { Files, Looking } from './way';

/** For someone who knows what it is: the app, and nothing to read. */
export const Again = () => (
  <div className="pt-1 pb-14 [--journey-ground:var(--sheet-bg,var(--cell))]" aria-hidden>
    <Laptop className="mx-auto max-w-72" />
  </div>
);

/** The download, which says how big it is. A Mac that doesn't say which chip it has is asked once the button is pressed. */
export function Get({ files, onLook, name = false, again = false }: { files: Files; onLook: (how: Looking) => void; name?: boolean; again?: boolean }) {
  const [asked, setAsked] = useState(false);
  const several = files.length > 1;
  const which = several && asked;
  return (
    <div className="grid w-full gap-1">
      <div className="flex flex-wrap items-center gap-3">
        {name && !which && (
          <div className="flex flex-1 basis-60 items-center gap-3">
            <Logo size={44} />
            <div className="min-w-0 leading-snug">
              <h3 className="text-callout font-bold">Arpely Helper</h3>
              <p className="text-footnote text-label2">A free app for your computer</p>
              <p className="text-footnote text-label2">Needs an AI, one is free</p>
            </div>
          </div>
        )}
        {which && <p className="w-full text-center text-subhead text-label2">Which chip? See Apple menu, About This Mac</p>}
        {several && !asked ? (
          <Button className="flex-1 basis-60" onClick={() => setAsked(true)}><MonitorDown size={20} aria-hidden />{`Download (${files.map((f) => f.megabytes).join(' or ')} MB)`}</Button>
        ) : (
          files.map((f) => (
            <a key={f.href} href={f.href} download onClick={() => onLook('downloaded')} className={`${buttonClass(several ? 'tonal' : 'primary')} flex-1 basis-56 whitespace-nowrap`}>
              <MonitorDown size={20} aria-hidden />
              {`${several ? f.label.replace('Mac with an ', '') : again ? 'Get the new one' : 'Download'} (${f.megabytes} MB)`}
            </a>
          ))
        )}
      </div>
      {!again && <button type="button" onClick={() => onLook('installed')} className="press mx-auto -mb-2 min-h-11 px-4 text-subhead font-semibold text-tint-text">I already have it</button>}
    </div>
  );
}
