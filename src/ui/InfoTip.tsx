import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info } from './icons';
import { useShortcuts } from '../app/shortcuts';
import { useAnchoredLayer } from './Popover';

// One tip open at a time across the whole app: opening another closes the first.
let openId: string | null = null;
const listeners = new Set<() => void>();
function setOpen(id: string | null) {
  openId = id;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/**
 * The ⓘ beside a term. Non-blocking: no scrim, the page stays usable, and the tip closes on Esc,
 * on a click elsewhere or when another tip opens. A real button, so it is reachable by keyboard.
 * `children` replaces the ⓘ with another trigger (with its own `className`), such as a "+n" chip.
 */
export function InfoTip({ text, label = 'More info', children, className }: { text: string; label?: string; children?: ReactNode; className?: string }) {
  const id = useId();
  const open = useSyncExternalStore(subscribe, () => openId === id);
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const tip = useRef<HTMLSpanElement>(null);
  // In a layer on <body>, not beside the button, so no container clips it and it never widens the page.
  const pos = useAnchoredLayer(open ? button : null, tip, { align: 'center', gap: -6, onLeave: () => setOpen(null) });

  useShortcuts({ Escape: () => setOpen(null) }, { enabled: open });
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!button?.contains(t) && !tip.current?.contains(t)) setOpen(null);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open, button]);

  return (
    <span className="inline-block align-middle">
      <button
        ref={setButton}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(open ? null : id)}
        className={className ?? 'press -m-2.5 grid size-11 place-items-center rounded-full text-label3-graphic active:text-label2'}
      >
        {children ?? <Info size={17} aria-hidden />}
      </button>
      {open &&
        createPortal(
          <span
            ref={tip}
            id={id}
            role="note"
            className="pop fade-in fixed z-60 w-max max-w-[min(--spacing(60),100vw_-_--spacing(6))] overflow-y-auto rounded-xl px-3.5 py-2.5 text-footnote leading-snug text-label"
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? 0, maxHeight: pos?.maxHeight, ['--origin' as string]: pos && `${pos.originX}px ${pos.below ? 'top' : 'bottom'}` }}
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  );
}
