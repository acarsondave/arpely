import { useEffect, useRef, type ReactNode } from 'react';
import { CaretLeft } from '../ui/icons';
import { SAFE_X } from '../ui/safeArea';
import { Ambient } from './Ambient';
import { Link, PHONE_TABS, ROUTES, type Route } from './router';
import { HeaderUtilities, UpdatePill } from './utilities';

// The 42rem reading column keeps 16px sides; a landscape phone's wider safe-area sides widen the box, not stack on it.
const readCol = `mx-auto max-w-[calc(var(--container-read)_-_--spacing(8)_+_max(env(safe-area-inset-left),--spacing(4))_+_max(env(safe-area-inset-right),--spacing(4)))] ${SAFE_X}`;
/* The bar's backdrop covers the status bar inset, the nav row and 16px under it, as Konsta's does. */
const backdrop = 'absolute inset-x-0 top-0 h-[calc(max(env(safe-area-inset-top),--spacing(4))+--spacing(15))]';
const scrollPad = 'scroll-pt-[calc(max(env(safe-area-inset-top),--spacing(4))+--spacing(15))]';

/** The tab bar, after Konsta's iOS Tabbar: opaque, docked in flow under the page, a hairline on top. */
function TabBar({ active }: { active: Route | null }) {
  return (
    <nav aria-label="Primary" className={`tab-bar shrink-0 pt-1 pb-[max(env(safe-area-inset-bottom),--spacing(2))] ${SAFE_X}`}>
      <ul className="mx-auto flex h-16 max-w-md justify-between gap-4">
        {PHONE_TABS.map((r) => {
          const on = r.id === active?.id;
          const { Icon } = r;
          return (
            <li key={r.id} className="flex flex-1">
              <Link
                to={r.path}
                aria-current={on ? 'page' : undefined}
                className={`flex flex-1 flex-col items-center justify-center py-1 text-tab font-medium ${on ? 'text-tint' : 'text-label'}`}
              >
                <Icon size={28} weight={on ? 'fill' : 'regular'} aria-hidden />
                {r.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The large-title collapse of Konsta's iOS navbar: over the title's own
 * height the large title slides up and is gone by halfway, and the compact title fades in over the
 * last two thirds. Written to the style directly, so scrolling never re-renders the page.
 */
function useLargeTitle() {
  const scroller = useRef<HTMLElement>(null);
  const large = useRef<HTMLDivElement>(null);
  const compact = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const s = scroller.current;
    const l = large.current;
    if (!s || !l) return;
    // The title row is a fixed h-13, so its height is read once, on the first scroll: read here, it forced a layout in
    // the middle of the launch's first draw. A new page is at its top, where the markup is already right.
    let [height, last] = [0, 0];
    const onScroll = () => {
      height ||= l.offsetHeight;
      const p = Math.min(Math.max(s.scrollTop / height, 0), 1);
      // Once collapsed, the rest of the page's scroll changes nothing here.
      if (p === last) return;
      last = p;
      l.style.transform = `translateY(-${p * height}px)`;
      l.style.opacity = String(1 - p * 2);
      if (compact.current) compact.current.style.opacity = String(p * 1.5 - 0.5);
    };
    s.addEventListener('scroll', onScroll, { passive: true });
    return () => s.removeEventListener('scroll', onScroll);
  }, []);
  return { scroller, large, compact };
}

/**
 * Phone and tablet frame (<1024), after Konsta's iOS navbar: the bar is sticky inside
 * the scroll area, so the page passes under its gradient and light blur, and its buttons sit in glass
 * capsules. The tab bar stays in flow under the page, so it never covers content.
 */
export function PhoneShell({
  active,
  title,
  sub,
  children,
}: {
  active: Route | null;
  title: string;
  sub?: ReactNode;
  children: ReactNode;
}) {
  const { scroller, large, compact } = useLargeTitle();
  const offTabs = !active || !PHONE_TABS.includes(active);
  return (
    <div className="relative isolate flex h-full flex-col bg-canvas text-label">
      <Ambient route={active} />
      {/* scroll-pt: keyboard focus and scrollIntoView stop below the bar's backdrop instead of under it. */}
      <main ref={scroller} className={`fade-bottom relative min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollPad}`}>
        <header className="pointer-events-none sticky top-0 z-20 pt-[max(env(safe-area-inset-top),--spacing(4))] text-body">
          <div aria-hidden className={`nav-blur ${backdrop}`} />
          <div aria-hidden className={`nav-fade ${backdrop}`} />
          <div data-nav-row className={`pointer-events-auto relative z-10 flex h-11 items-center ${offTabs ? 'justify-between' : 'justify-end'} ${readCol}`}>
            {offTabs && (
              <div className="glass me-2 flex h-full items-center rounded-full">
                <Link to={ROUTES.today.path} className="flex h-11 items-center gap-0.5 pr-3 pl-2 text-body text-tint-text">
                  <CaretLeft size={22} weight="bold" aria-hidden />
                  Today
                </Link>
              </div>
            )}
            {/* Appears once the large title has scrolled away. On phone the date and streak live only here. */}
            {/* It gives way to the capsule: with the update pill and capo showing, a narrow phone has no room for both. On its side the tuner has its tuning picker here. */}
            <div ref={compact} className={`min-w-0 overflow-hidden leading-tight font-semibold text-ellipsis whitespace-nowrap opacity-0 first:mx-2 ${active?.id === 'tuner' ? 'sideways:hidden' : ''}`}>
              <span aria-hidden>{title}</span>
              {sub && <div className="num truncate text-footnote leading-tight font-medium opacity-75">{sub}</div>}
            </div>
            <div className="glass ms-auto flex h-full shrink-0 items-center rounded-full empty:hidden">
              {active?.id === 'today' ? <HeaderUtilities /> : <UpdatePill />}
            </div>
          </div>
          <div ref={large} className={`pointer-events-auto relative flex h-13 items-center ${offTabs ? '' : 'sideways:-mt-12'} ${readCol}`}>
            <h1 className="text-large font-bold">{title}</h1>
          </div>
        </header>
        {/* No top gap: each page owns its first margin, and flow-root keeps it inside, or this box jumps
            when the page's code lands. Bottom room so the last row scrolls fully clear of the fade; the in-flow tab bar already pads the home
            indicator, so the safe-area inset is added only without one. No fill, so the room shows through; only 1x Windows/Linux at 768-1023px lose subpixel text. */}
        <div className={`flow-root ${active ? 'pb-8' : 'pb-[calc(--spacing(8)+env(safe-area-inset-bottom))]'} ${readCol}`}>{children}</div>
      </main>
      {active && <TabBar active={active} />}
    </div>
  );
}
