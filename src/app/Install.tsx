import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { encode } from 'uqr';
import {
  AppWindow,
  ArrowSquareOut,
  Check,
  CloudCheck,
  Compass,
  Copy,
  DeviceMobile,
  DotsThree,
  DotsThreeVertical,
  DownloadSimple,
  Export,
  MonitorDown,
  Plus,
  PlusSquare,
  X,
} from '../ui/icons';
import { moduleForChords } from '../plan/curriculum';
import { Button } from '../ui/Button';
import { holdInert } from '../ui/inert';
import { KeyHint } from '../ui/Kbd';
import { Logo } from '../ui/Logo';
import { Wordmark } from '../ui/Wordmark';
import { useDesktop } from '../ui/media';
import { Overlay } from '../ui/parts';
import { LandingArt, MenuArt, Ringed, WindowArt } from './installArt';
import { isStandalone, nudgeDue, platformOf, promptInstall, useInstall, writeInstallState, type Platform } from './installState';
import { pausedLabel, savedMb, useOffline } from './offline';
import { useShortcuts } from './shortcuts';

/*
 * The install screens.
 * I1 sits before setup's first step, I2 greets the installed app's first open, I3 is Today's one reminder and
 * I4 the Settings row with its sheet. The larger drawings live in installArt.tsx.
 */

/* ------------------------------------------------------------------ platform */

/** Android waits this long for the browser's one-tap offer before showing the menu steps instead. */
const PROMPT_GRACE_MS = 3000;

/** This browser's platform, live: a late install offer or an install from another tab switches it. */
export function usePlatform(): { p: Platform; waiting: boolean } {
  const { prompt, installed } = useInstall();
  const [grace, setGrace] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setGrace(false), PROMPT_GRACE_MS);
    return () => clearTimeout(t);
  }, []);
  const p = platformOf(navigator.userAgent, { touchPoints: navigator.maxTouchPoints, prompt, installed: installed || isStandalone() });
  return { p, waiting: p === 'android-menu' && grace };
}

const isIos = (p: Platform) => p === 'ios-safari' || p === 'ios-chrome' || p === 'inapp-ios';
/** The link the QR and Copy link carry: this deployment's app, never a fixed domain. */
const appUrl = () => `${location.origin}/app`;

/* ------------------------------------------------------------------ drawings */

/** An iOS switch, drawn small (a picture, not a control). */
const MiniSwitch = () => (
  <span className="relative block h-4.5 w-7.5 rounded-full bg-ok">
    <span className="absolute top-0.5 right-0.5 size-3.5 rounded-full bg-knob shadow-knob" />
  </span>
);
/** A control named inline in a step's text. */
const I = ({ children }: { children: ReactNode }) => (
  <span className="mx-0.5 inline-grid size-6 translate-y-0.75 place-items-center rounded-md bg-cell2 align-baseline text-label">{children}</span>
);
const B = ({ children }: { children: ReactNode }) => <b className="font-semibold">{children}</b>;

/** Chrome and Edge's install control: a monitor with a down arrow. */
const InstallGlyph = () => <MonitorDown size={17} weight="bold" />;
/** Firefox for Windows' web apps button, drawn generically: a window with a plus. */
const FfGlyph = () => (
  <span className="relative">
    <AppWindow size={17} />
    <Plus size={9} weight="bold" className="absolute -right-1 -bottom-0.5 rounded-full bg-cell2" />
  </span>
);

type Step = { text: ReactNode; art: ReactNode };
const tile = (icon: ReactNode, bg = 'bg-cell2') => (
  <Ringed round={false} className={`size-9 ${bg}`}>
    {icon}
  </Ringed>
);
const pill = (label: string, bg = 'bg-cell2') => <Ringed className={`h-9 px-3.5 text-footnote font-semibold ${bg}`}>{label}</Ringed>;

/** Steps per platform. Wording follows Apple, Google and Mozilla's help pages (PWA-INSTALL.md, sources). */
function stepsFor(p: Platform, desk: boolean): Step[] {
  const bg = desk ? 'bg-cell' : 'bg-cell2';
  const add = { text: <>Tap <B>Add to Home Screen</B></>, art: tile(<PlusSquare size={22} />) };
  switch (p) {
    case 'ios-safari':
      return [
        { text: <>Tap <I><DotsThree size={18} weight="bold" /></I> then <B>Share</B></>, art: tile(<Export size={20} />) },
        add,
        { text: <>Leave <B>Open as Web App</B> on and tap <B>Add</B></>, art: <MiniSwitch /> },
      ];
    case 'ios-chrome':
      return [{ text: <>Tap <I><Export size={16} weight="bold" /></I> <B>Share</B> in the address bar</>, art: tile(<Export size={20} />) }, add, { text: <>Tap <B>Add</B></>, art: pill('Add') }];
    case 'android-menu':
      return [
        { text: <>Tap <I><DotsThreeVertical size={18} weight="bold" /></I> next to the address bar</>, art: tile(<DotsThreeVertical size={20} weight="bold" />) },
        { text: <>Tap <B>Install and create shortcut</B></>, art: tile(<DownloadSimple size={20} />) },
        { text: <>Tap <B>Install</B></>, art: pill('Install') },
      ];
    case 'android-firefox':
      return [
        { text: <>Tap <I><DotsThreeVertical size={18} weight="bold" /></I> the menu</>, art: tile(<DotsThreeVertical size={20} weight="bold" />) },
        { text: <>Tap <B>Add to Home screen</B></>, art: tile(<DeviceMobile size={20} />) },
        { text: <>Tap <B>Add automatically</B></>, art: pill('Add') },
      ];
    case 'inapp-ios':
      return [
        { text: <>Tap <I><DotsThree size={18} weight="bold" /></I> in this window</>, art: tile(<DotsThree size={20} weight="bold" />) },
        { text: <>Tap <B>Open in Safari</B></>, art: tile(<Compass size={20} />) },
      ];
    case 'inapp-android':
      return [
        { text: <>Tap <I><DotsThreeVertical size={18} weight="bold" /></I> at the top</>, art: tile(<DotsThreeVertical size={20} weight="bold" />) },
        { text: <>Tap <B>Open in Chrome</B></>, art: tile(<ArrowSquareOut size={20} />) },
      ];
    case 'mac-safari':
      return [
        { text: <>Choose <B>File</B>, then <B>Add{'\u00a0'}to{'\u00a0'}Dock</B></>, art: <Ringed round={false} className={`h-8 px-2.5 text-subhead font-semibold ${bg}`}>File</Ringed> },
        { text: <>Click <B>Add</B></>, art: <Ringed className={`h-8 px-3 text-subhead font-semibold ${bg}`}>Add</Ringed> },
      ];
    case 'firefox-win':
      return [
        { text: <>Click the web apps button in the address bar</>, art: <Ringed className={`size-8 ${bg}`}><FfGlyph /></Ringed> },
        { text: <>Pin it to your taskbar when asked</>, art: <Ringed className={`h-8 px-3 text-subhead font-semibold ${bg}`}>Yes</Ringed> },
      ];
    case 'chrome':
    case 'edge':
      // Reached only when the browser made no one-tap offer: the control still sits in the address bar.
      return [
        { text: <>Click <I><InstallGlyph /></I> at the end of the address bar</>, art: <Ringed className={`size-8 ${bg}`}><InstallGlyph /></Ringed> },
        { text: <>Click <B>Install</B></>, art: <Ringed className={`h-8 px-3 text-subhead font-semibold ${bg}`}>Install</Ringed> },
      ];
    default:
      return [];
  }
}

/** Numbered steps; text left, a drawing of the exact control right. */
function StepList({ steps, desk = false }: { steps: Step[]; desk?: boolean }) {
  if (steps.length === 0) return null;
  return (
    <ol className={`overflow-hidden rounded-card [&>*+*]:shadow-[0_-.5px_0_var(--sep)] ${desk ? 'bg-cell2/60' : 'bg-cell card-edge'}`}>
      {steps.map((x, i) => (
        <li key={i} className={`flex items-center gap-3 px-4 ${desk ? 'min-h-15 py-2' : 'min-h-16 py-2.5'}`}>
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-tint num text-footnote font-bold text-on-tint">{i + 1}</span>
          <span className="min-w-0 flex-1 text-body leading-snug">{x.text}</span>
          <span className="flex min-w-15 shrink-0 items-center justify-end" aria-hidden>
            {x.art}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * A QR for this deployment's /app, drawn at runtime so a preview and arpely.com each point at themselves.
 * Always dark modules on white, in both themes, so any camera reads it.
 */
export function QR({ size = 168, url = appUrl() }: { size?: number; url?: string }) {
  const { size: n, data } = encode(url, { ecc: 'M', border: 0 });
  let d = '';
  data.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x} ${y}h1v1h-1z`)));
  return (
    <span className="inline-block rounded-2xl bg-qr-paper p-2 card-edge">
      <svg width={size} height={size} viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label={`QR code for ${url.replace(/^https?:\/\//, '')}`} shapeRendering="crispEdges">
        <path d={d} fill="var(--color-qr-ink)" />
      </svg>
    </span>
  );
}

function PhonePane({ size = 172 }: { size?: number }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <QR size={size} />
      <div>
        <div className="text-callout font-semibold">On your phone</div>
        <div className="text-subhead text-label2">Scan to set up your phone</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ copy */

const WHY = 'It opens like an app and works offline, even with no signal.';
const WHY_DESK = 'It opens in its own window and works offline.';
const SKIP = 'Continue in browser';
/** How long Copied stays before the button reads Copy link again. */
const COPIED_MS = 2000;

const TITLE: Record<Platform, string> = {
  'ios-safari': 'Add Arpely to your Home Screen',
  'ios-chrome': 'Add Arpely to your Home Screen',
  android: 'Install Arpely',
  'android-menu': 'Install Arpely',
  'android-firefox': 'Add Arpely to your Home screen',
  'inapp-ios': 'Open Arpely in Safari',
  'inapp-android': 'Open Arpely in Chrome',
  chrome: 'Install Arpely',
  edge: 'Install Arpely',
  'mac-safari': 'Add Arpely to your Dock',
  'firefox-win': 'Install Arpely',
  'firefox-mac': 'Take Arpely to your phone',
  installed: 'Arpely is installed',
};

/* ------------------------------------------------------------------ frames */

/**
 * Setup's frame without the step dots: installing isn't a setup question, so it doesn't count as a step.
 * Phone: brand bar, centred body, actions at the foot. Desktop: copy and actions left, the stage right.
 */
function Pre({ label, title, why, children, actions, stage }: { label: string; title: string; why?: string; children?: ReactNode; actions: ReactNode; stage: ReactNode }) {
  const desk = useDesktop();
  useScreenDialog(`${label}:${desk}`);
  const body = desk ? (
    <div role="dialog" aria-modal="true" aria-label={label} data-install-screen className="fixed inset-0 z-50 flex flex-col bg-canvas text-label">
      <header className="flex h-16 shrink-0 items-center px-(--pad-desk-x)">
        <span className="flex items-center gap-2.5">
          <Logo size={30} />
          <Wordmark size={19} />
        </span>
      </header>
      <main className="thin-scroll grid min-h-0 flex-1 place-items-center overflow-y-auto px-(--pad-setup-x) pt-2 pb-10">
        <div className="grid w-full max-w-340 grid-cols-[minmax(--spacing(75),0.72fr)_minmax(0,1.28fr)] items-center gap-(--gap-setup)">
          <section className="min-w-0">
            <h1 tabIndex={-1} data-focus-container className="text-(length:--text-setup-title) leading-setup-title font-bold tracking-tight">
              {title}
            </h1>
            {why && <p className="mt-3 max-w-110 text-body leading-snug text-label2">{why}</p>}
            {children && <div className="mt-6 max-w-110">{children}</div>}
            <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
          </section>
          <section aria-label="Where Arpely goes" className="card-edge min-w-0 rounded-stage bg-cell">
            {stage}
          </section>
        </div>
      </main>
    </div>
  ) : (
    <div role="dialog" aria-modal="true" aria-label={label} data-install-screen className="fixed inset-0 z-50 flex flex-col bg-canvas pt-[env(safe-area-inset-top)] text-label">
      <div className="flex h-14 shrink-0 items-center px-4">
        <Logo size={26} />
        <span className="ml-2 flex"><Wordmark size={18} /></span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5">
        <div className="flex min-h-full flex-col justify-center pt-2 pb-6">
          {stage}
          <div className="mb-6 text-center">
            <h1 tabIndex={-1} data-focus-container className="text-title2 leading-tight font-bold tracking-tight text-balance">
              {title}
            </h1>
            {why && <p className="mx-auto mt-2 max-w-75 text-subhead leading-snug text-balance text-label2">{why}</p>}
          </div>
          {children}
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-1 px-5 pt-3 pb-[max(--spacing(5),env(safe-area-inset-bottom))]">{actions}</div>
    </div>
  );
  return createPortal(body, document.body);
}

/**
 * The install screens are full-screen dialogs, out of the app's tree: the app behind them is inert (no Tab,
 * click or screen reader), and the heading takes focus on arrival and whenever the screen changes.
 */
function useScreenDialog(key: string) {
  useEffect(() => holdInert(document.getElementById('root')), []);
  useEffect(() => {
    document.querySelector<HTMLElement>('[data-install-screen] h1')?.focus();
  }, [key]);
}

/** Setup's buttons: flat; desktop's are the 44px subhead pill, phone's span the width. */
function Btn({ className = '', ...rest }: Parameters<typeof Button>[0]) {
  const desk = useDesktop();
  return <Button flat size={desk ? 'desk' : 'md'} className={`${desk ? '' : 'w-full'} ${className}`} {...rest} />;
}
/** Enter runs the primary action on desktop; the hint shows only there. */
function Enter({ label, children }: { label: string; children: ReactNode }) {
  return useDesktop() ? (
    <KeyHint label={label} keys={['↵']}>
      {children}
    </KeyHint>
  ) : (
    children
  );
}

/* =================================================================== I1 install, before setup's first step */

/**
 * Shown once per browser profile, never in the installed app. Never a gate: Continue in browser is always there
 * and leads to setup's first step with nothing else changed.
 */
export function InstallScreen({ onContinue }: { onContinue: () => void }) {
  const desk = useDesktop();
  const { p, waiting } = usePlatform();
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const [busy, setBusy] = useState(false);

  const install = () => {
    if (busy) return;
    setBusy(true);
    promptInstall()
      .catch((err: unknown) => console.error('Install prompt failed', err))
      .finally(() => setBusy(false));
  };
  // In-app webviews often have no clipboard at all; that is the same answer as a refused write.
  // A second Copy restarts the Copied time rather than being cut short by the first one's timer.
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  const copy = () =>
    (navigator.clipboard?.writeText(appUrl()) ?? Promise.reject(new Error('no clipboard'))).then(
      () => {
        setCopied('yes');
        clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setCopied(null), COPIED_MS);
      },
      () => {
        clearTimeout(copiedTimer.current);
        setCopied('failed');
      },
    );
  const { prompt } = useInstall();
  const oneTap = p === 'android' || ((p === 'chrome' || p === 'edge') && prompt);
  useShortcuts({ Enter: oneTap ? install : onContinue, Escape: () => undefined }, { modal: true });

  // Bare tint text: the app's plain kind is a filled cell, so drop the fill but keep the press.
  const skip = (label = SKIP, kind: 'tonal' | 'plain' = oneTap || p.startsWith('inapp') ? 'plain' : 'tonal') => (
    <Btn kind={kind} onClick={onContinue} className={kind === 'plain' ? 'bg-transparent! shadow-none! hover:bg-(--desk-hover)! active:bg-(--desk-press)!' : ''}>
      {label}
    </Btn>
  );
  const installBtn = (
    <Enter label="Install">
      <Btn onClick={install} disabled={busy} className={desk ? 'min-w-40' : ''}>
        <DownloadSimple size={desk ? 19 : 20} weight="bold" aria-hidden />
        Install
      </Btn>
    </Enter>
  );
  const actions =
    p === 'installed' ? (
      skip(desk ? 'Continue here' : SKIP, desk ? 'tonal' : 'plain')
    ) : oneTap ? (
      <>
        {installBtn}
        {skip(SKIP, desk ? 'tonal' : 'plain')}
      </>
    ) : p === 'inapp-android' ? (
      <>
        <a href={`intent://${location.host}/app#Intent;scheme=https;package=com.android.chrome;end`} className={buttonLink}>
          <ArrowSquareOut size={20} weight="bold" aria-hidden />
          Open in Chrome
        </a>
        {skip('Continue here', 'plain')}
      </>
    ) : p === 'inapp-ios' ? (
      <>
        <Btn kind="tonal" onClick={() => void copy()}>
          {copied === 'yes' ? <Check size={20} weight="bold" aria-hidden /> : <Copy size={20} weight="bold" aria-hidden />}
          {copied === 'yes' ? 'Link copied' : 'Copy link'}
        </Btn>
        {skip('Continue here', 'plain')}
      </>
    ) : p === 'firefox-mac' ? (
      <Enter label="Continue">
        <Btn onClick={onContinue} className={desk ? 'min-w-40' : ''}>
          {SKIP}
        </Btn>
      </Enter>
    ) : (
      skip()
    );

  const why =
    p === 'installed'
      ? desk
        ? 'It opened in its own window. You can close this tab.'
        : 'Open it there to set up. You can close this tab.'
      : p.startsWith('inapp')
        ? 'Apps open links in their own window. Arpely installs from your browser.'
        : p === 'firefox-mac'
          ? 'Firefox on Mac can’t install web apps. Arpely still works offline in this tab.'
          : desk
            ? WHY_DESK
            : WHY;

  const steps = oneTap || waiting ? [] : stepsFor(p, desk);
  const copyFailed = copied === 'failed' && (
    <p role="alert" className="mt-3 text-center text-subhead text-bad">
      Couldn’t copy. The link is {location.host}/app
    </p>
  );

  if (!desk) {
    return (
      <Pre label={TITLE[p]} title={TITLE[p]} why={why} actions={actions} stage={<div className="pt-2 pb-6"><LandingArt done={p === 'installed'} /></div>}>
        <StepList steps={steps} />
        {copyFailed}
      </Pre>
    );
  }
  const desktopArt = (
    <>
      {p === 'mac-safari' && <MenuArt />}
      {p === 'firefox-win' && <WindowArt glyph={<FfGlyph />} />}
      {(p === 'chrome' || p === 'edge') && <WindowArt glyph={<InstallGlyph />} />}
      <LandingArt done={p === 'installed'} />
    </>
  );
  return (
    <Pre
      label={TITLE[p]}
      title={TITLE[p]}
      why={why}
      actions={actions}
      stage={
        p === 'firefox-mac' ? (
          <div className="grid place-items-center gap-5 p-[clamp(--spacing(8),4vw,--spacing(16))] text-center">
            <QR size={220} />
            <div>
              <div className="text-title3 font-bold">On your phone</div>
              <div className="mt-1 text-body text-label2">Scan, then add Arpely to your Home Screen</div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-[clamp(--spacing(6),3vw,--spacing(12))] p-[clamp(--spacing(6),3vw,--spacing(12))]">
            <div className="min-w-0 space-y-6">{desktopArt}</div>
            <div className="border-l border-sep/70 pl-[clamp(--spacing(6),3vw,--spacing(12))]">
              <PhonePane />
            </div>
          </div>
        )
      }
    >
      {steps.length > 0 && <StepList desk steps={steps} />}
      {copyFailed}
    </Pre>
  );
}

const buttonLink = 'flex h-12.5 w-full items-center justify-center gap-2 rounded-full bg-tint px-5 text-callout font-semibold text-on-tint press';

/* =================================================================== I2 first open in the installed app */

/** What the browser tab handed over: setup's chord answers and the module they lead to. */
export type CarriedAnswers = { chords: string[]; heard: string[]; module: number | null };

/** Saving for offline, then how much is kept. Hidden where there is no service worker to wait for. */
function OfflineLine() {
  const state = useOffline();
  if (state.status === 'off' || state.status === 'full') return null;
  return (
    <div role="status" className="flex min-h-12 items-center gap-3 rounded-2xl bg-cell px-4 card-edge">
      {state.status !== 'ready' ? (
        <>
          <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-cell2" aria-hidden>
            {/* Paused (Data Saver, offline) holds still: a sweep would claim progress that isn't happening. */}
            {state.status === 'saving' && <span className="fx-sweep absolute inset-y-0 left-0 w-2/5 rounded-full bg-tint" />}
          </span>
          <span className="text-subhead text-label2">{state.status === 'paused' ? `Saving for offline: ${pausedLabel(state.why).toLowerCase()}` : 'Saving for offline'}</span>
        </>
      ) : (
        <>
          <CloudCheck size={22} weight="fill" className="shrink-0 text-ok" aria-hidden />
          <span className="flex-1 text-subhead font-medium">Ready offline</span>
          <span className="num text-subhead text-label2">{savedMb(state)} MB</span>
        </>
      )}
    </div>
  );
}

function Carried({ carried }: { carried: CarriedAnswers }) {
  const chords = [...new Set([...carried.chords, ...carried.heard])];
  const module = carried.module ?? moduleForChords(chords);
  const shown = chords.length > 4 ? `${chords.slice(0, 4).join(', ')} +${chords.length - 4}` : chords.join(', ');
  return (
    <section aria-label="Carried over from your browser">
      <h2 className="mb-1.5 px-4 text-footnote text-label2">Carried over from your browser</h2>
      <div className="overflow-hidden rounded-card bg-cell card-edge [&>*+*]:shadow-[0_-.5px_0_var(--sep)]">
        {chords.length > 0 && (
          <div className="flex min-h-12 items-center gap-3 px-4">
            <span className="flex-1 text-body">Chords</span>
            <span className="text-body text-label2">{shown}</span>
          </div>
        )}
        <div className="flex min-h-12 items-center gap-3 px-4">
          <span className="flex-1 text-body">Start at</span>
          <span className="num text-body text-label2">Module {module}</span>
        </div>
      </div>
    </section>
  );
}

/** Shown once, the first time Arpely runs installed. The mic is asked on the next screen, here in the app. */
export function WelcomeScreen({ carried, setup, onContinue, error = false }: { carried: CarriedAnswers | null; setup: boolean; onContinue: () => void; error?: boolean }) {
  const desk = useDesktop();
  useShortcuts({ Enter: onContinue, Escape: () => undefined }, { modal: true });
  const title = carried ? 'Picked up where you left off' : 'Arpely is ready';
  const failed = error && (
    <p role="alert" className="text-center text-subhead text-bad">
      Couldn't save your answers. Try again.
    </p>
  );
  const cta = (
    <Enter label="Continue">
      <Btn onClick={onContinue} className={desk ? 'min-w-40' : ''}>
        {carried && setup ? 'Carry on' : setup ? 'Set up' : 'Start'}
      </Btn>
    </Enter>
  );
  if (desk) {
    const chords = carried ? [...new Set([...carried.chords, ...carried.heard])] : [];
    return (
      <Pre
        label="Welcome to Arpely"
        title={title}
        actions={
          <div className="flex flex-col items-end gap-2">
            {failed}
            {cta}
          </div>
        }
        stage={
          <div className="grid place-items-center gap-8 p-[clamp(--spacing(8),4vw,--spacing(16))]">
            <Logo size={132} assemble />
            {chords.length > 0 && (
              <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Chords carried over">
                {chords.map((c) => (
                  <span key={c} className="grid h-11 min-w-11 place-items-center rounded-xl bg-tint px-3 text-callout font-bold text-on-tint">
                    {c}
                  </span>
                ))}
              </div>
            )}
          </div>
        }
      >
        <div className="space-y-4">
          {carried && <Carried carried={carried} />}
          <OfflineLine />
        </div>
      </Pre>
    );
  }
  return <WelcomePhone title={title} carried={carried} failed={failed} cta={cta} />;
}

function WelcomePhone({ title, carried, failed, cta }: { title: ReactNode; carried: CarriedAnswers | null; failed: ReactNode; cta: ReactNode }) {
  useScreenDialog('Welcome to Arpely');
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Welcome to Arpely" data-install-screen className="fixed inset-0 z-50 flex flex-col bg-canvas pt-[env(safe-area-inset-top)] text-label">
      <div className="flex h-14 shrink-0 items-center px-4">
        <Logo size={26} />
        <span className="ml-2 flex"><Wordmark size={18} /></span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5">
        <div className="flex min-h-full flex-col justify-center pt-2 pb-6">
          <div className="flex flex-col items-center">
            <Logo size={96} assemble />
            <h1 tabIndex={-1} data-focus-container className="mark-word mt-6 text-center text-title1 font-bold tracking-tight">
              {title}
            </h1>
          </div>
          <div className="mt-8 space-y-4">
            {carried && <Carried carried={carried} />}
            <OfflineLine />
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-1 px-5 pt-3 pb-[max(--spacing(5),env(safe-area-inset-bottom))]">
        {failed}
        {cta}
      </div>
    </div>,
    document.body,
  );
}

/* =================================================================== I4 the sheet / dialog behind Settings and the reminder */

export function InstallSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const desk = useDesktop();
  const { p } = usePlatform();
  const { prompt } = useInstall();
  const [busy, setBusy] = useState(false);
  const install = () => {
    if (busy) return;
    setBusy(true);
    promptInstall()
      .then((r) => r === 'accepted' && onClose())
      .catch((err: unknown) => console.error('Install prompt failed', err))
      .finally(() => setBusy(false));
  };
  const installBtn = prompt && (
    <Button flat size={desk ? 'desk' : 'md'} onClick={install} disabled={busy} className={desk ? 'min-w-36' : 'flex-1'}>
      <DownloadSimple size={desk ? 19 : 20} weight="bold" aria-hidden />
      Install
    </Button>
  );
  const footer = desk ? (
    <>
      <Button flat size="desk" kind="tonal" onClick={onClose}>
        Not now
      </Button>
      {installBtn}
    </>
  ) : (
    installBtn || undefined
  );
  return (
    <Overlay open={open} onClose={onClose} title="Install Arpely" footer={footer} setupKit>
      {desk ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-8 px-6 pb-6">
          <div className="space-y-4">
            <p className="text-body leading-snug text-label2">{WHY_DESK}</p>
            {prompt ? <WindowArt glyph={<InstallGlyph />} /> : <StepList desk steps={stepsFor(p, true)} />}
          </div>
          <PhonePane />
        </div>
      ) : (
        <div className="space-y-4 pt-1 pb-[max(--spacing(4),env(safe-area-inset-bottom))]">
          <p className="px-1 text-center text-subhead text-label2">{WHY}</p>
          {!prompt && <StepList steps={stepsFor(p, false)} />}
        </div>
      )}
    </Overlay>
  );
}

/* =================================================================== I3 one reminder on Today */

/**
 * After the second session finished in a browser tab, once, while Arpely isn't installed (installEntry.tsx
 * loads it only then). Any answer (install, show me, close) sets `reminded` and it never comes back.
 */
export function InstallNudge({ desk = false }: { desk?: boolean }) {
  const { p } = usePlatform();
  const { prompt, state } = useInstall();
  // Decided on arrival: the reminder stays up for this visit even after a tap records the answer.
  const [shown] = useState(() => nudgeDue(state));
  const [gone, setGone] = useState(false);
  const [sheet, setSheet] = useState(false);
  // A browser with no install steps and no offer (Firefox on Mac) would open an empty sheet.
  if (!shown || p === 'installed' || (!prompt && stepsFor(p, desk).length === 0)) return null;
  const ios = isIos(p);
  const answer = () => writeInstallState({ reminded: true });
  const act = () => {
    answer();
    setGone(true);
    if (prompt) promptInstall().catch((err: unknown) => console.error('Install prompt failed', err));
    else setSheet(true);
  };
  return (
    <>
      {!gone && (
        <div role="status" className={`fade-in flex shrink-0 items-center gap-3 rounded-card bg-cell py-1.5 pr-1 pl-4 card-edge ${desk ? '' : 'mb-2'}`}>
          <DownloadSimple size={22} weight="duotone" className="shrink-0 text-tint" aria-hidden />
          <p className="min-w-0 flex-1 py-2 text-callout leading-snug">
            {ios ? 'Add Arpely to your Home Screen. It works offline.' : desk ? 'Install Arpely. It opens in its own window and works offline.' : 'Install Arpely. It works offline.'}
          </p>
          <button type="button" onClick={act} className="press h-11 shrink-0 rounded-full px-3 text-subhead font-semibold text-tint-text">
            {ios ? 'Show me' : 'Install'}
          </button>
          <button
            type="button"
            aria-label="Don’t show again"
            onClick={() => {
              answer();
              setGone(true);
            }}
            className="press grid size-11 shrink-0 place-items-center rounded-full text-label2"
          >
            <X size={18} weight="bold" aria-hidden />
          </button>
        </div>
      )}
      <InstallSheet open={sheet} onClose={() => setSheet(false)} />
    </>
  );
}
