import type { ReactNode } from 'react';
import { SrLive } from '../ui/feedback';
import { useDesktop, useNarrowPhone } from '../ui/media';
import { useSidewaysPhone } from '../ui/orientation';
import { SAFE_X } from '../ui/safeArea';
import type { Follow } from './follow';

/** Loop / Count-in: the control shows its own state. */
export function Chip({ on, icon, label, onClick }: { on: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  const desk = useDesktop();
  // At 320, or beside Start on a phone's side, a two-digit loop bar ("Bar 12") would clip Count-in at the roomier padding.
  const narrowPhone = useNarrowPhone(), sideways = useSidewaysPhone();
  const narrow = narrowPhone || (!desk && sideways);
  return (
    <button aria-pressed={on} onClick={onClick} className={`press flex h-11 min-w-0 flex-auto items-center justify-center whitespace-nowrap rounded-full font-semibold ${narrow ? 'gap-1 px-2' : 'gap-2 px-3'} ${desk ? 'text-callout' : 'text-subhead'} ${on ? 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--tint)_55%,transparent)]!' : 'bg-cell text-label2 shadow-[inset_0_0_0_1px_var(--sep)]!'}`}>
      {icon}{label}
    </button>
  );
}

/** This pass so far (desktop side column): only notes already reached count. */
export function Stats({ follow }: { follow: Follow }) {
  const done = Object.values(follow.marks);
  const clean = done.filter((m) => m === 'heard').length;
  return (
    <dl className="mt-1 grid grid-cols-2 gap-2 border-t border-sep pt-3">
      <div className="rounded-card bg-cell2/60 px-3 py-2.5">
        <dt className="text-footnote font-semibold text-label2">This pass</dt>
        <dd className="num text-title2 font-bold leading-tight">{done.length === 0 ? <span className="text-label2">–</span> : <><span className="text-ok">{clean}</span><span className="text-label2"> / {done.length}</span></>}</dd>
      </div>
      <div className="rounded-card bg-cell2/60 px-3 py-2.5">
        <dt className="text-footnote font-semibold text-label2">Passes</dt>
        <dd className="num text-title2 font-bold leading-tight">{follow.passes}</dd>
      </div>
    </dl>
  );
}

/** The page body: phone padding or the desktop pane's, as the drills' frame has it. */
export function Shell({ children, sr }: { children: ReactNode; sr: string }) {
  const desk = useDesktop();
  return (
    <div className={`flex h-full min-w-0 flex-col overflow-hidden bg-canvas text-label ${desk ? 'px-8 pb-6' : `${SAFE_X} pt-[calc(env(safe-area-inset-top)+--spacing(3))] pb-[max(env(safe-area-inset-bottom),--spacing(4))] sideways:pt-2 sideways:pb-[max(env(safe-area-inset-bottom),--spacing(2))]`}`}>
      {sr && <SrLive>{sr}</SrLive>}
      {children}
    </div>
  );
}
