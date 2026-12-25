import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ExitGhost } from './exit';
import { useShortcuts } from '../app/shortcuts';
import { Kbd } from './Kbd';

type Align = 'start' | 'end' | 'center';

/** The nearest a floating layer comes to the viewport's edge. */
const EDGE = 12;

type Placed = { top: number; left: number; width: number; maxHeight: number; below: boolean; originX: number };

/**
 * The nearest ancestor that actually scrolls vertically: the anchor must stay inside its visible rect.
 * Computed overflow-y alone is not enough, since overflow-x: hidden on a chip strip computes y as auto.
 */
function scrollParent(el: HTMLElement) {
  for (let p = el.parentElement; p; p = p.parentElement)
    if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  return null;
}

/** Whether the anchor sits in sticky or fixed chrome inside its scroll area, so it never scrolls away. */
function pinned(el: HTMLElement, parent: HTMLElement) {
  for (let p: HTMLElement | null = el; p && p !== parent; p = p.parentElement)
    if (/sticky|fixed/.test(getComputedStyle(p).position)) return true;
  return false;
}

/**
 * Keeps a layer (popover, menu, InfoTip) beside its anchor and inside the viewport: on the side with
 * more room unless it fits below, shifted sideways rather than past an edge, never wider than the
 * viewport and never taller than its side (it scrolls instead). In a dialog, "fits below" stops at
 * the footer, so the layer never covers its buttons. It follows resizes, scrolls and its
 * own content; when the anchor scrolls out of its scroll area, or under its pinned bar, the layer closes,
 * as a native menu does.
 */
export function useAnchoredLayer(
  anchor: HTMLElement | null,
  layer: RefObject<HTMLElement | null>,
  { width, align, gap, edge = EDGE, onLeave }: { width?: number; align: Align; gap: number; edge?: number; onLeave?: () => void },
) {
  const [placed, setPlaced] = useState<Placed | null>(null);
  const leave = useRef(onLeave);
  useLayoutEffect(() => {
    leave.current = onLeave;
  });
  useLayoutEffect(() => {
    if (!anchor) return;
    // Closing because the anchor scrolled away: the layer would fade where the anchor no longer is, so it just goes.
    const exitNow = () => {
      if (layer.current) layer.current.dataset.gone = '';
      leave.current?.();
    };
    const parent = scrollParent(anchor);
    // The pinned bar at the top of the scroll area (its scroll-padding-top) hides what passes under it,
    // so an anchor behind the bar has left as surely as one scrolled out of the area. An anchor that
    // rides in the bar itself (the header's buttons) is never under it.
    const covered = parent && !pinned(anchor, parent) ? parseFloat(getComputedStyle(parent).scrollPaddingTop) || 0 : 0;
    const place = (e?: Event) => {
      const el = layer.current;
      if (e?.type === 'scroll' && e.target instanceof Node && el?.contains(e.target)) return;
      const a = anchor.getBoundingClientRect();
      const view = parent?.getBoundingClientRect();
      if (view && (a.bottom <= view.top + covered || a.top >= view.bottom)) return exitNow();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.min(width ?? el?.offsetWidth ?? 0, vw - 2 * edge);
      const h = el?.scrollHeight ?? 0;
      const roomBelow = vh - a.bottom - gap - edge;
      const roomAbove = a.top - gap - edge;
      // In a sheet or dialog, a layer that fits below only by covering the footer's buttons goes above instead.
      // The dialog's own footer: a nested dialog's footer doesn't count.
      const dialog = anchor.closest('[role="dialog"]');
      const foot = [...(dialog?.querySelectorAll('footer') ?? [])].find((f) => f.closest('[role="dialog"]') === dialog);
      const floor = foot?.getBoundingClientRect().top ?? vh;
      const below = Math.min(vh, floor) - a.bottom - gap - edge >= h || (roomAbove < h && roomBelow >= roomAbove);
      const maxHeight = Math.max(below ? roomBelow : roomAbove, 0);
      const shown = Math.min(h, maxHeight);
      const top = Math.min(Math.max(edge, below ? a.bottom + gap : a.top - gap - shown), vh - shown - edge);
      const x = align === 'end' ? a.right - w : align === 'center' ? a.left + a.width / 2 - w / 2 : a.left;
      const left = Math.min(Math.max(edge, x), vw - w - edge);
      // A full-width row is wider than its menu, so its centre says nothing: grow from the pinned edge.
      const pinned = align === 'end' ? w : align === 'start' ? 0 : w / 2;
      const originX = a.width > w ? pinned : Math.min(Math.max(a.left + a.width / 2 - left, 0), w);
      const next = { top, left, width: w, maxHeight, below, originX };
      setPlaced((p) => (p && (Object.keys(next) as (keyof Placed)[]).every((k) => p[k] === next[k]) ? p : next));
    };
    place();
    const grown = new ResizeObserver(() => place());
    if (layer.current) grown.observe(layer.current);
    // WebKit can drop the scroll event that carries the anchor away, so watch the anchor itself too.
    const gone = new IntersectionObserver((seen) => seen.some((s) => !s.isIntersecting) && exitNow(), {
      root: parent,
      rootMargin: `-${covered}px 0px 0px 0px`,
    });
    if (parent) gone.observe(anchor);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      grown.disconnect();
      gone.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor, layer, width, align, gap, edge]);
  return anchor ? placed : null;
}

/**
 * A surface anchored to the control that opened it (menus, Quick Setup, the sync details). Not
 * modal: no scrim unless asked, Esc, a press outside or the opener pressed again closes it, and focus moves in on open and
 * back to the opener on close. It goes above the anchor when there is more room there.
 */
export function Popover({
  anchor,
  onClose,
  label,
  align = 'start',
  width = 280,
  gap = 8,
  edge,
  raised,
  scrim = false,
  role = 'dialog',
  children,
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
  label: string;
  align?: Exclude<Align, 'center'>;
  width?: number;
  /** Space between the anchor and the layer. */
  gap?: number;
  /** Least distance kept from the viewport edges. */
  edge?: number;
  /** Today's menus: the deeper shadow stack for that layout. */
  raised?: 'phone' | 'desk';
  /** Phone context menus dim the page so the lifted row reads as the subject. */
  scrim?: boolean;
  role?: 'dialog' | 'menu';
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pos = useAnchoredLayer(anchor, ref, { width, align, gap, edge, onLeave: onClose });
  // The effect below runs once per open, to focus only then, so a press outside reads the newest onClose here.
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!anchor) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = ref.current?.querySelector<HTMLElement>('[role^="menuitem"]:not([disabled]), button:not([disabled]), input');
    (first ?? ref.current)?.focus();
    let pressed = false;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      pressed = anchor.contains(t);
      if (!pressed && !ref.current?.contains(t)) close.current();
    };
    // The opener's click closes here, before it can open again. Letting go of the long press that opened a row's
    // menu clicks that row too, so only a press begun since counts, or a key's click, which has no detail.
    const again = (e: MouseEvent) => {
      if (!anchor.contains(e.target as Node) || (!pressed && e.detail > 0)) return;
      e.stopPropagation();
      close.current();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('click', again, true);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('click', again, true);
      opener?.focus({ preventScroll: true });
    };
  }, [anchor]);

  useShortcuts({ Escape: onClose }, { modal: true, enabled: !!anchor });
  if (!anchor) return null;
  return createPortal(
    // A real wrapper (display: contents, so layout is unchanged) gives the exit copy one root to take.
    <div className="contents">
      <ExitGhost />
      {scrim && <div className="scrim scrim-blur z-40" aria-hidden />}
      <div
        ref={ref}
        tabIndex={-1}
        role={role}
        aria-label={label}
        data-focus-container
        onKeyDown={(e) => role === 'menu' && moveFocus(e)}
        className={`pop ${raised === 'phone' ? 'pop-menu ' : raised === 'desk' ? 'pop-menu-desk ' : ''}menu-in fixed z-50 overflow-x-hidden overflow-y-auto overscroll-contain ${raised === 'desk' ? 'rounded-2xl' : 'rounded-card'} text-label`}
        style={{ top: pos?.top ?? -9999, left: pos?.left ?? 0, width: pos?.width ?? width, maxHeight: pos?.maxHeight, ['--origin' as string]: pos && `${pos.originX}px ${pos.below ? 'top' : 'bottom'}` }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Arrow keys walk a menu's items, wrapping at the ends, as a native menu does. */
function moveFocus(e: React.KeyboardEvent<HTMLDivElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])')];
  if (items.length === 0) return;
  e.preventDefault();
  const at = items.indexOf(document.activeElement as HTMLElement);
  const next = e.key === 'ArrowDown' ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
  items[next]?.focus();
}

export type MenuItem = {
  label: string;
  icon: ReactNode;
  run: () => void;
  /** Shown as a keycap on desktop, where the key works while the row is selected. */
  keys?: string;
  danger?: boolean;
  /** Radio items (the routine switcher) mark the current choice. */
  checked?: boolean;
  /** Why the item can't be used now; the item shows it and stays in place, disabled. */
  unavailable?: string;
  /** Does nothing here (a move at the list's end): the phone menu keeps it, disabled, so its shape never changes; desktop drops it. */
  off?: boolean;
};

/**
 * A row's context menu (B3), flat, with one hairline before its last (destructive) item. Phone is the iOS
 * anatomy: label first, a trailing 20px icon, 50px rows. Desktop is the dense ContextMenu: inset 36px
 * items, leading icon, keycap at the end.
 */
export function ContextItems({ items, onClose, desk }: { items: MenuItem[]; onClose: () => void; desk: boolean }) {
  const shown = desk ? items.filter((item) => !item.off) : items;
  return (
    <div className={desk ? 'p-1.5' : 'py-1'}>
      {shown.map((item, i) => {
        const last = i === shown.length - 1;
        const tone = item.off ? 'text-label3' : item.danger ? 'text-bad-text' : '';
        return (
          <Fragment key={item.label}>
            {desk && last && <div role="separator" className="mx-2 my-1 h-px bg-sep" />}
            <button
              type="button"
              role="menuitem"
              disabled={item.off}
              onClick={() => {
                onClose();
                item.run();
              }}
              className={`flex w-full items-center text-left focus-visible:bg-(--desk-hover) focus-visible:outline-none ${tone} ${
                desk ? 'hover-fill h-9 gap-2.5 rounded-lg px-2.5 text-subhead' : `min-h-12.5 gap-3 px-4 text-callout ${item.off ? '' : 'active:bg-(--desk-press)'} ${last ? 'hair-t' : ''}`
              }`}
            >
              {desk && (
                <span className={`grid shrink-0 place-items-center ${item.danger ? '' : 'text-label2'}`} aria-hidden>
                  {item.icon}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {desk ? (
                item.keys && <Kbd>{item.keys}</Kbd>
              ) : (
                <span className="grid shrink-0 place-items-center" aria-hidden>
                  {item.icon}
                </span>
              )}
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}

/** The items of a menu, in groups separated by a hairline. Choosing one closes the menu first. */
export function MenuList({ groups, onClose, keys = false }: { groups: MenuItem[][]; onClose: () => void; keys?: boolean }) {
  return (
    <div className="py-1.5">
      {groups
        .filter((g) => g.length > 0)
        .map((g, gi) => (
          <div key={gi} className={gi ? 'mt-1.5 border-t border-sep/70 pt-1.5' : ''}>
            {g.map((item) => (
              <button
                key={item.label}
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={item.checked}
                disabled={item.unavailable !== undefined}
                onClick={() => {
                  onClose();
                  item.run();
                }}
                className={`flex min-h-11 w-full items-center gap-3 px-4 text-left text-body focus-visible:bg-(--desk-hover) focus-visible:outline-none ${item.unavailable !== undefined ? 'text-label3' : `hover-fill ${item.danger ? 'text-bad-text' : ''}`}`}
              >
                <span className={`grid w-5 shrink-0 place-items-center ${item.danger || item.unavailable !== undefined ? '' : 'text-label2'}`} aria-hidden>
                  {item.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{item.label}</span>
                  {item.unavailable && <span className="block text-footnote">{item.unavailable}</span>}
                </span>
                {keys && item.keys && <Kbd>{item.keys}</Kbd>}
              </button>
            ))}
          </div>
        ))}
    </div>
  );
}
