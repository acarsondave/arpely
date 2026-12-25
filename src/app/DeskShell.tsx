import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Keyboard } from '../ui/icons';
import { useInputLevel, useInputState } from '../audio/browser';
import { Kbd, KeyHint } from '../ui/Kbd';
import { LiveMeter } from '../ui/feedback';
import { Logo } from '../ui/Logo';
import { Wordmark } from '../ui/Wordmark';
import { DeskDialog } from '../ui/overlays';
import { useFullNav } from '../ui/media';
import { Ambient } from './Ambient';
import { MicIcon, micName, micShort } from './mic';
import { DESK_NAV, Link, navigate, ROUTES, type Route } from './router';
import { SHORTCUTS, useShortcuts } from './shortcuts';
import { UpdatePill } from './HeaderPills';
import { getSessionPlan } from '../plan/session';

const ROW = 'flex h-11 items-center rounded-xl';
const rowShape = (rail: boolean) => (rail ? `${ROW} w-11 justify-center` : `${ROW} w-full gap-3 px-3`);

function NavLink({ route, on, rail }: { route: Route; on: boolean; rail: boolean }) {
  const { Icon } = route;
  return (
    <KeyHint label={rail ? route.title : undefined} keys={[route.key]} side="right" className={rail ? '' : 'w-full'}>
      <Link
        to={route.path}
        aria-current={on ? 'page' : undefined}
        aria-label={rail ? route.title : undefined}
        className={`${rowShape(rail)} text-subhead ${on ? 'is-selected font-semibold text-label' : 'hover-fill text-label2'}`}
      >
        <Icon size={21} weight={on ? 'fill' : 'regular'} className={on ? 'text-tint' : ''} aria-hidden />
        {!rail && <span className="truncate">{route.title}</span>}
      </Link>
    </KeyHint>
  );
}

/** The always-on audio fact: which input is live and how loud; the hint gives a long name in full. Goes to Settings, where the mic is managed. */
function InputRow({ rail }: { rail: boolean }) {
  const state = useInputState();
  const level = useInputLevel();
  return (
    <KeyHint label={rail || state.status === 'live' ? micShort(state) : 'Input level'} side="right" className={rail ? '' : 'w-full'}>
      <Link to={ROUTES.settings.path} aria-label={micName(state)} className={`${rowShape(rail)} hover-fill text-label2`}>
        {/* The sidebar marks a mic you can use, started or not: green while it's allowed. */}
        <MicIcon state={state} size={21} granted />
        {!rail && <span className="min-w-0 flex-1 truncate text-subhead">{micShort(state)}</span>}
        {!rail && state.status === 'live' && <LiveMeter level={level} kind="status" />}
      </Link>
    </KeyHint>
  );
}

function DeskNav({ active, rail, onShortcuts }: { active: Route | null; rail: boolean; onShortcuts: () => void }) {
  return (
    <nav
      aria-label="Primary"
      className={`flex h-full shrink-0 flex-col border-r border-sep bg-side py-4 ${rail ? 'w-(--desk-rail) items-center' : 'w-(--desk-nav) px-3'}`}
    >
      <div className={`flex h-11 items-center gap-2.5 ${rail ? 'justify-center' : 'px-2'}`}>
        <Logo size={30} />
        {!rail && <Wordmark size={20} />}
      </div>
      <div className={`mt-5 flex flex-col gap-0.5 ${rail ? 'items-center' : ''}`}>
        {DESK_NAV.map((r) => (
          <NavLink key={r.id} route={r} on={r.id === (active?.under ?? active?.id)} rail={rail} />
        ))}
      </div>
      <div className="flex-1" />
      {/* Today's header carries the pill; elsewhere it waits here, clear of whatever a page puts at its top right. */}
      {active?.id !== 'today' && (
        <div className={`mb-2 flex empty:hidden ${rail ? '' : 'px-1'}`}>
          <UpdatePill iconOnly={rail} hint={rail} />
        </div>
      )}
      <div className={`flex flex-col gap-0.5 ${rail ? 'items-center' : ''}`}>
        <NavLink route={ROUTES.tuner} on={active?.id === 'tuner'} rail={rail} />
        <InputRow rail={rail} />
        <KeyHint label="Keyboard shortcuts" keys={['?']} side="right" className={rail ? '' : 'w-full'}>
          <button type="button" onClick={onShortcuts} aria-label={rail ? 'Keyboard shortcuts' : undefined} className={`${rowShape(rail)} hover-fill text-label2`}>
            <Keyboard size={21} aria-hidden />
            {!rail && <span className="text-subhead">Shortcuts</span>}
          </button>
        </KeyHint>
      </div>
    </nav>
  );
}

function ShortcutSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <DeskDialog open={open} onClose={onClose} title="Keyboard shortcuts" size="sm">
      <div className="px-6 pt-1 pb-7">
        {SHORTCUTS.map((g) => (
          <section key={g.title}>
            <h3 className="mb-1.5 text-subhead font-semibold text-label2">{g.title}</h3>
            <dl className="divide-y divide-sep/60">
              {g.rows.map((r) => (
                <div key={r.label} className="flex h-11 items-center justify-between gap-4">
                  <dt className="text-subhead">{r.label}</dt>
                  <dd className="flex gap-1">
                    {r.keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </DeskDialog>
  );
}

/** Desktop frame (≥1024): the nav plus the active pane over the room (art on overview screens only). Owns the
    global keys (1-5, T, ?, Esc) and the shortcut sheet. Labels from 1280; a 72px icon rail below that and on immersive routes. */
export function DeskShell({ active, bare, children }: { active: Route | null; bare?: boolean; children: ReactNode }) {
  const fullNav = useFullNav();
  // Practice takes the icon rail too: a live session gives the width to the work. Read once on the way in, since the
  // plan is cleared at the summary. With no session the visit goes on to the practice room: a rail would flash first.
  const practice = active?.id === 'practice';
  const session = useMemo(() => practice && getSessionPlan() !== null, [practice]);
  const rail = !fullNav || !!active?.immersive || session;
  const [sheet, setSheet] = useState(false);
  // Esc leaves an immersive route for the page it was opened from.
  const lastPage = useRef<string>(ROUTES.today.path);
  useEffect(() => {
    if (active && !active.immersive) lastPage.current = active.path;
  }, [active]);

  const go = Object.fromEntries([...DESK_NAV, ROUTES.tuner].map((r) => [r.key.toLowerCase(), () => navigate(r.path)]));
  useShortcuts({
    ...go,
    '?': () => setSheet(true),
    Escape: active?.immersive ? () => navigate(lastPage.current) : undefined,
  }, { base: true });

  return (
    <div className="relative isolate flex h-full overflow-hidden bg-canvas text-label">
      <Ambient route={active} bare={bare} />
      <DeskNav active={active} rail={rail} onShortcuts={() => setSheet(true)} />
      <main className="thin-scroll relative min-h-0 min-w-0 flex-1 overflow-y-auto has-[[data-page-fixed]]:overflow-clip">{children}</main>
      <ShortcutSheet open={sheet} onClose={() => setSheet(false)} />
    </div>
  );
}
