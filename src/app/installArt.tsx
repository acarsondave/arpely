import type { ReactNode } from 'react';
import { Check } from '../ui/icons';
import { Logo } from '../ui/Logo';
import { platformOf } from './installState';

/* The install screens' drawings, built from tokens: the only colour is the accent on the control to use. */

/** The thing to tap, ringed in the accent. */
export const Ringed = ({ children, round = true, className = '' }: { children: ReactNode; round?: boolean; className?: string }) => (
  <span className={`grid place-items-center text-label shadow-ring ${round ? 'rounded-full' : 'rounded-tip'} ${className}`}>{children}</span>
);

const Installed = ({ ring }: { ring: string }) => (
  <span className={`absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-ok text-canvas ring-2 ${ring}`}>
    <Check size={12} weight="bold" />
  </span>
);

/** Where it lands: a home screen with Arpely's tile among blank ones. */
function HomeGrid({ done = false }: { done?: boolean }) {
  const cols = 4;
  return (
    <div role="img" aria-label={done ? 'Arpely is on your Home Screen' : 'Arpely on your Home Screen'} className="mx-auto grid w-full max-w-67 grid-cols-[repeat(4,--spacing(13))] justify-between gap-y-3">
      {Array.from({ length: cols * 2 }, (_, i) =>
        i === cols + 1 ? (
          <span key={i} className="flex flex-col items-center gap-1.5">
            <span className="fx-land relative">
              <Logo size={52} />
              {done && <Installed ring="ring-canvas lg:ring-cell" />}
            </span>
            <span className="text-footnote leading-none font-medium">Arpely</span>
          </span>
        ) : (
          <span key={i} className="flex flex-col items-center gap-1.5" aria-hidden>
            <span className="size-13 rounded-icon bg-cell2" />
            <span className="h-3.25 w-9 rounded-full bg-cell2/70" />
          </span>
        ),
      )}
    </div>
  );
}

/** A browser window with the install control ringed at the end of its address bar. */
export function WindowArt({ glyph }: { glyph?: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-canvas shadow-window" aria-hidden>
      <div className="flex h-12 items-center gap-3 bg-cell2/70 px-4">
        <span className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-2.5 rounded-full bg-label3/50" />
          ))}
        </span>
        <span className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full bg-canvas pr-1 pl-4">
          <span className="min-w-0 flex-1 truncate num text-subhead text-label2">{location.host}/app</span>
          {glyph && <Ringed className="size-7 bg-cell2">{glyph}</Ringed>}
        </span>
      </div>
      <div className="grid grid-cols-[1fr_2fr] gap-3 p-4">
        <span className="h-20 rounded-xl bg-label3/20" />
        <span className="flex flex-col gap-2">
          <span className="h-3 w-3/5 rounded-full bg-label3/30" />
          <span className="h-3 w-4/5 rounded-full bg-label3/20" />
          <span className="h-3 w-2/5 rounded-full bg-label3/20" />
        </span>
      </div>
    </div>
  );
}

/** Dock or taskbar: Arpely's tile among blank ones, one fewer where all five don't fit. The tray is see-through, so the tick's ring is too, over the page. */
function DockArt({ done = false, name = 'Dock' }: { done?: boolean; name?: string }) {
  return (
    <div className="@container">
      <div role="img" aria-label={`Arpely in your ${name}`} className="mx-auto flex w-fit items-end gap-3 rounded-dock bg-cell2/70 px-4 py-3">
        {[0, 1, 2, 3, 4].map((i) =>
          i === 3 ? (
            <span key={i} className="fx-land relative -translate-y-1">
              <Logo size={52} />
              {done && <Installed ring="ring-cell2/70 shadow-[0_0_0_2px_var(--canvas)] lg:shadow-[0_0_0_2px_var(--cell)]" />}
            </span>
          ) : (
            <span key={i} className="size-11 rounded-xl bg-cell2 first:@max-[19.25rem]:hidden" aria-hidden />
          ),
        )}
      </div>
    </div>
  );
}

/** Safari for Mac: the File menu open on Add to Dock. */
export function MenuArt() {
  return (
    <div className="overflow-hidden rounded-2xl bg-canvas shadow-window" aria-hidden>
      <div className="flex h-9 items-center gap-5 bg-cell2/70 px-4 text-subhead">
        <span className="font-bold">Safari</span>
        <span className="rounded-md bg-tint px-2 font-medium text-on-tint">File</span>
        <span className="text-label2">Edit</span>
        <span className="text-label2">View</span>
      </div>
      <div className="mt-1 mr-3 ml-18 max-w-57.5 rounded-xl bg-cell p-1.5 text-subhead shadow-menu">
        <div className="px-2.5 py-1.5 text-label2">New Window</div>
        <div className="px-2.5 py-1.5 text-label2">New Tab</div>
        <div className="my-1 h-px bg-sep" />
        <div className="rounded-lg bg-tint px-2.5 py-1.5 font-semibold text-on-tint">Add to Dock…</div>
        <div className="px-2.5 py-1.5 text-label2">Share</div>
      </div>
      <div className="h-4" />
    </div>
  );
}

/** Where Arpely lands on this device, at any window size: a computer's Dock or taskbar, else a home screen. */
export function LandingArt({ done }: { done: boolean }) {
  const ua = navigator.userAgent;
  // Asked without `installed`, which would hide the device.
  const device = platformOf(ua, { touchPoints: navigator.maxTouchPoints });
  if (device === 'mac-safari' || device === 'chrome' || device === 'edge' || device === 'firefox-win')
    return <DockArt done={done} name={/Windows/.test(ua) ? 'taskbar' : 'Dock'} />;
  return <HomeGrid done={done} />;
}
