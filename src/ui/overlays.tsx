import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from './icons';
import { useShortcuts } from '../app/shortcuts';
import { KeyHint } from './Kbd';
import { holdInert } from './inert';
import { ExitGhost } from './exit';
import { motionTiming } from './media';
import { settle } from './settle';

/**
 * Makes the overlay modal for real: the app behind it is inert (no Tab, click or screen-reader
 * access, since overlays portal outside #root), focus moves in on open and back to the opener on close.
 */
/**
 * Puts focus back where it was before an overlay opened. When that was nothing (the page body, or
 * an element the overlay's change removed), it goes to the page's home control, so it never drops
 * to <body>.
 */
export function returnFocus(opener: HTMLElement | null) {
  if (opener && opener !== document.body && opener.isConnected) opener.focus();
  else document.querySelector<HTMLElement>('#root [data-focus-home]')?.focus();
}

function useModal(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const app = document.getElementById('root');
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const release = holdInert(app);
    ref.current?.focus();
    return () => {
      release();
      returnFocus(opener);
    };
  }, [open]);
  return ref;
}

/** `well` is the disc's fill: sheets use their own group colour, not the stepped cell2. */
export function CloseButton({ onClick, label = 'Close', well = 'bg-cell2', className = '' }: { onClick: () => void; label?: string; well?: string; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={`hover-fill grid size-11 place-items-center rounded-full text-label2 ${className}`}>
      <span className={`grid size-8 place-items-center rounded-full ${well}`}>
        <X size={16} weight="bold" aria-hidden />
      </span>
    </button>
  );
}

type OverlayProps = { open: boolean; onClose: () => void; title: string; footer?: ReactNode; children: ReactNode; lead?: ReactNode; /** A touch beside it, or a swipe down, doesn't close it: only its buttons and Escape do. */ steady?: boolean };

const DIALOG_WIDTH = { xs: 'w-85', sm: 'w-110', md: 'w-150', lg: 'w-210' } as const;

/** Desktop form of a phone sheet that asks for a decision or a short flow (shortcut sheet, confirm). Centred
    over a scrim; Esc or the scrim closes it, and it hides every shortcut layer below it. Narrower inset on a phone. */
export function DeskDialog({ open, onClose, title, steady, size = 'md', footer, lead, bare, describedBy, children }: OverlayProps & { size?: keyof typeof DIALOG_WIDTH; /** The body carries its own heading; `title` still names the dialog. */ bare?: boolean; describedBy?: string }) {
  const ref = useModal(open);
  useShortcuts({ Escape: onClose }, { modal: true, enabled: open });
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4 sm:p-8 text-label">
      <ExitGhost />
      <div className="scrim scrim-desk" onClick={steady ? undefined : onClose} aria-hidden />
      <div
        ref={ref}
        tabIndex={-1}
        data-focus-container
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-describedby={describedBy}
        className={`pop pop-dialog dialog-in relative flex max-h-(--desk-dialog-max-h) max-w-full flex-col overflow-hidden rounded-panel ${DIALOG_WIDTH[size]}`}
      >
        {!bare && (
          <header className="flex h-16 shrink-0 items-center gap-3 pr-3 pl-6">
            {lead && <span className="-ml-3 shrink-0">{lead}</span>}
            <h2 className="min-w-0 flex-1 truncate text-title3 font-bold tracking-tight">{title}</h2>
            <KeyHint label="Close" keys={['Esc']} side="left">
              <CloseButton onClick={onClose} />
            </KeyHint>
          </header>
        )}
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-sep px-6 py-4">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Desktop form of a phone sheet whose content you check against the page (task editor, song info).
 * Slides in from the right; the page stays visible beside it.
 */
export function SidePanel({ open, onClose, title, footer, lead, children }: OverlayProps) {
  const ref = useModal(open);
  useShortcuts({ Escape: onClose }, { modal: true, enabled: open });
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 text-label">
      <ExitGhost />
      <div className="scrim scrim-desk" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        tabIndex={-1}
        data-focus-container
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="pop side-in absolute inset-y-2 right-2 flex w-(--desk-side-panel) flex-col overflow-hidden rounded-panel"
      >
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-sep pr-3 pl-6">
          {lead && <span className="-ml-3 shrink-0">{lead}</span>}
          <h2 className="min-w-0 flex-1 truncate text-title3 font-bold tracking-tight">{title}</h2>
          <KeyHint label="Close" keys={['Esc']} side="left">
            <CloseButton onClick={onClose} />
          </KeyHint>
        </header>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="flex shrink-0 items-center gap-3 border-t border-sep px-6 py-4">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

/** How far down (share of the sheet's height) or how fast (px/ms) a drag must end to dismiss, as on iOS. */
const DISMISS_SHARE = 0.25;
const DISMISS_SPEED = 0.5;
/** A flick only counts once the sheet has really moved, so a wobbling tap never throws the sheet away. */
const FLICK_MIN_PX = 24;
/** Flick speed is measured over this recent stretch of the drag, not the last event alone. */
const FLICK_WINDOW_MS = 80;

/**
 * The settle's transform transition for a release at `speed` px/ms toward a target `distance` px away: the
 * `--ease-out` token, timed (between `--dur-press` and `--dur-enter`) and with its first handle lowered so
 * the sheet leaves at the finger's speed (`settle`).
 */
function handoff(el: HTMLElement, speed: number, distance: number): string {
  const { easing } = motionTiming('--dur-fast', '--ease-out', el);
  const shortest = motionTiming('--dur-press', '--ease-out', el).duration;
  const longest = motionTiming('--dur-enter', '--ease-out', el).duration;
  const m = /\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,/.exec(easing);
  if (!m) throw new Error(`--ease-out (${easing}) is not a cubic-bezier, so a release can't hand its speed to the settle`);
  const [x1, y1] = [Number(m[1]), Number(m[2])];
  const { ms, lift } = settle(speed, distance, y1 / x1, shortest, longest);
  // Only the first handle's height changes; the rest of the curve is the token's.
  return `transform ${Math.round(ms)}ms ${easing.replace(/,\s*[\d.]+/, `, ${+(x1 * lift).toFixed(3)}`)}`;
}

/**
 * Moves the sheet by hand: with the finger, or settling to `to` (by `move`, the release's handoff) and then
 * calling `then`. Only the transform's transition ever changes, so a sheet caught or released mid-enter
 * keeps fading in rather than jumping to full opacity.
 */
function moveSheet(el: HTMLElement, to: string, then?: () => void, move = 'transform var(--dur-fast) var(--ease-out)') {
  el.style.transition = then === undefined && to !== '' ? 'opacity var(--dur-enter) var(--ease-out)' : `${move}, opacity var(--dur-enter) var(--ease-out)`;
  el.style.transform = to;
  if (!then) return;
  // Children's transitions bubble transitionend too, and a skipped transition never fires it; the timer backs it up.
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    el.removeEventListener('transitionend', onEnd);
    window.clearTimeout(timer);
    then();
  };
  const onEnd = (e: TransitionEvent) => {
    if (e.target === el && e.propertyName === 'transform') finish();
  };
  const ms = parseFloat(getComputedStyle(el).transitionDuration) * 1000 || 0;
  const timer = window.setTimeout(finish, ms + 50);
  el.addEventListener('transitionend', onEnd);
}

/** Sets the scrim by hand: tracking the finger (no transition) or easing to `opacity` ('' hands it back to CSS). */
function shadeScrim(el: HTMLElement, opacity: string, follow: boolean) {
  el.style.transition = follow ? 'none' : '';
  el.style.opacity = opacity;
}

/**
 * The grabber's promise: dragging the sheet's top edge down moves the sheet with the finger, and letting go
 * past a quarter of its height (or with a flick) slides it away; short of that it settles back.
 */
function useDragDismiss(sheet: RefObject<HTMLDivElement | null>, scrim: RefObject<HTMLDivElement | null>, onClose: () => void) {
  const drag = useRef<{ y: number; h: number; dy: number; trail: { t: number; dy: number }[] } | null>(null);
  // The scrim thins as the sheet comes down, then fades out with it or comes back as it settles.
  const shade = (opacity: string, follow: boolean) => {
    if (scrim.current) shadeScrim(scrim.current, opacity, follow);
  };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if ((e.target as Element).closest('button, a, input') || !sheet.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      // Caught mid-settle, the sheet stays where it is under the finger rather than jumping back to rest.
      const t = getComputedStyle(sheet.current).transform;
      const live = !t || t === 'none' ? 0 : Math.max(0, new DOMMatrixReadOnly(t).m42);
      if (live > 0) moveSheet(sheet.current, `translateY(${live}px)`);
      // Read the height once: reading it after each move's transform would force a style pass per event.
      drag.current = { y: e.clientY - live, h: sheet.current.offsetHeight, dy: live, trail: [{ t: e.timeStamp, dy: live }] };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || !sheet.current) return;
      const dy = Math.max(0, e.clientY - d.y);
      d.dy = dy;
      d.trail.push({ t: e.timeStamp, dy });
      // Keep one point at or before the window start, so sparse events still measure the whole stretch.
      while (d.trail.length > 2 && e.timeStamp - (d.trail[1]?.t ?? e.timeStamp) >= FLICK_WINDOW_MS) d.trail.shift();
      moveSheet(sheet.current, `translateY(${dy}px)`);
      shade(String(1 - dy / d.h), true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag.current;
      drag.current = null;
      if (!d || !sheet.current) return;
      const from = d.trail[0];
      const last = d.trail[d.trail.length - 1];
      // A pull that stopped before the finger lifted is a hold, not a flick.
      const moving = !!last && e.timeStamp - last.t < FLICK_WINDOW_MS;
      // Release speed, px/ms down; a held finger hands over none.
      const speed = from && last && moving ? (last.dy - from.dy) / Math.max(1, last.t - from.t) : 0;
      const flick = moving && d.dy > FLICK_MIN_PX && speed > DISMISS_SPEED;
      if (d.dy > d.h * DISMISS_SHARE || flick) {
        shade('0', false);
        // Already off screen when it closes, so the exit has nothing left to play.
        sheet.current.setAttribute('data-gone', '');
        moveSheet(sheet.current, 'translateY(100%)', onClose, handoff(sheet.current, speed, d.h - d.dy));
      } else {
        shade('', false);
        moveSheet(sheet.current, '', undefined, handoff(sheet.current, -speed, d.dy));
      }
    },
    onPointerCancel: () => {
      drag.current = null;
      shade('', false);
      if (sheet.current) moveSheet(sheet.current, '');
    },
  };
}

/**
 * Phone bottom sheet: grabber, a centred title between the lead control
 * and Close, scrollable body, footer under a hairline. `tall` opens at full height for lists that
 * change while open. `heading` replaces the title text (an icon or tip beside it). The scrim, Esc
 * (hardware keyboards) or dragging the top edge down closes it.
 */
export function Sheet({ open, onClose, title, steady, heading, footer, lead, tall = false, setupKit = false, bare = false, children }: OverlayProps & { heading?: ReactNode; tall?: boolean; /** Setup's b4 kit: a 14px rise and a 20px body foot, where Today's b2 kit uses 16px and 32px. */ setupKit?: boolean; /** No title row: the body carries its own heading and the footer the way out; `title` still names the sheet. */ bare?: boolean }) {
  const ref = useModal(open);
  const scrim = useRef<HTMLDivElement>(null);
  const drag = useDragDismiss(ref, scrim, onClose);
  useShortcuts({ Escape: onClose }, { modal: true, enabled: open });
  if (!open) return null;
  return createPortal(
    // No positioned wrapper: scrim and sheet stack on the page directly; a shared
    // stacking context rasterised the sheet's shadow a level off from it.
    <div className="contents text-label">
      <ExitGhost />
      <div ref={scrim} className="scrim z-50" onClick={steady ? undefined : onClose} aria-hidden />
      <div
        ref={ref}
        tabIndex={-1}
        data-focus-container
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`sheet fixed inset-x-0 z-50 bottom-0 mx-auto flex max-w-read flex-col overflow-hidden rounded-t-panel pb-[env(safe-area-inset-bottom)] ${tall ? 'h-(--sheet-tall)' : 'max-h-(--sheet-max-h)'} ${setupKit ? '[--sheet-rise:--spacing(3.5)]' : ''}`}
      >
        <div {...(steady ? {} : drag)} className="shrink-0 touch-none">
          <div className={`mx-auto mt-2 h-1.5 w-10 rounded-full bg-label3-graphic/50 ${steady ? 'invisible' : ''}`} aria-hidden />
          {!bare && (
            <header className="relative flex h-14 items-center justify-center px-14">
              {lead && <span className="absolute left-1">{lead}</span>}
              <h2 className="truncate text-body font-semibold">{heading ?? title}</h2>
              <CloseButton onClick={onClose} well="bg-(--sheet-cell)" className="absolute right-2" />
            </header>
          )}
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 ${setupKit ? 'pb-5' : 'pb-8'}`}>{children}</div>
        {footer && <footer className="hair-above flex shrink-0 items-center gap-3 px-4 pt-3 pb-7">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
