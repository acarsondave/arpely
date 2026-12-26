import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CaretDown, Check, Ear, MapPin, Microphone, Play, X } from '../ui/icons';
import { audioInput, useInputLevel, useInputState, useMicLease } from '../audio/browser';
import type { MicLease } from '../audio/lease';
import type { InputState } from '../audio/input';
import { micSentence } from '../app/mic';
import { navigate, ROUTES } from '../app/router';
import { useShortcuts } from '../app/shortcuts';
import { useGuitarPitch } from '../app/guitarPitch';
import { chordsBy, moduleForChords, MODULES, STARTER_CHORDS, starterPlan, taught } from '../plan/curriculum';
import { setSessionPlan } from '../plan/session';
import { useOpening } from '../plan/useOpening';
import { storageSentence } from '../store/db';
import { holdInert } from '../ui/inert';
import { returnFocus } from '../ui/overlays';
import { knownChordsOf, library, useLibrary } from '../store/library';
import { type Onboarding as Progress, type OnboardingStep, type Task } from '../store/model';
import { getPref } from '../store/prefs';
import { Button } from '../ui/Button';
import { ErrLine } from '../ui/ErrLine';
import { LiveMeter, SrLive } from '../ui/feedback';
import { InfoTip } from '../ui/InfoTip';
import { KeyHint } from '../ui/Kbd';
import { Logo } from '../ui/Logo';
import { Wordmark } from '../ui/Wordmark';
import { useDesktop } from '../ui/media';
import { PlanPreview } from '../ui/PlanPreview';
import { micHearer } from '../audio/micHearer';
import { ProvenChords } from '../audio/struck';
import { useHeardNotes } from '../audio/notes';
import { OPEN_STRINGS } from '../audio/openStrings';
import { Headstock, type HeadstockLayout } from '../ui/Headstock';
import { GuitarTag } from '../app/GuitarTag';
import { ChordGrid } from './ChordGrid';
import { ModulePicker } from './ModulePicker';
import { SignInOffer } from './SignInOffer';
import { placedChords } from './trigger';

const FRESH: Progress = { status: 'open', step: 1, chords: [], heard: [], module: null, mic: false };
/** Progress's chord check: the chord step alone, from nothing. */
const PLACING: Progress = { ...FRESH, step: 2 };

/** Notes heard before step 1 counts the microphone as working. */
const NOTES_NEEDED = 3;

/** The mic as setup holds it: turned off when setup closes, unless C3 hands it on to Practice. */
const Lease = createContext<MicLease | null>(null);
function useLease() {
  const lease = useContext(Lease);
  if (!lease) throw new Error('Onboarding steps must render inside Onboarding');
  return lease;
}
/** Listening this long without a new note offers a way on, in case the mic hears nothing. */
const PATIENCE_MS = 12_000;

type Save = (next: Progress) => void;

/* ------------------------------------------------------------------ frame */

function Steps({ step, desk }: { step: OnboardingStep; desk: boolean }) {
  return (
    <ol className="flex items-center gap-1.5" aria-label={`Step ${step} of 3`}>
      {([1, 2, 3] as const).map((n) => (
        <li
          key={n}
          aria-current={n === step ? 'step' : undefined}
          className={`grid h-7 place-items-center rounded-full ${desk ? '' : 'transition-[width] duration-(--dur-base)'} ${n === step ? 'w-10 bg-tint text-on-tint' : n < step ? 'w-7 bg-ok-bg text-ok' : 'w-7 bg-cell2 text-label2'}`}
        >
          {n < step ? <Check size={14} weight="bold" aria-label="done" /> : <span className="num text-footnote font-bold">{n}</span>}
        </li>
      ))}
    </ol>
  );
}

const Title = ({ children, tip, desk }: { children: ReactNode; tip?: string; desk: boolean }) => (
  <h1 tabIndex={-1} data-focus-container className={`flex items-center font-bold tracking-tight ${desk ? 'gap-1.5 text-(length:--text-setup-title) leading-setup-title' : 'mb-5 justify-center gap-1 text-center text-title2'}`}>
    {children}
    {tip && <InfoTip text={tip} />}
  </h1>
);

/**
 * Full screen on phone (no tab bar: there is nothing else to do yet); copy and actions beside a large live stage on desktop.
 * The header stays mounted across steps, so the current step's pill hands its width over instead of jumping.
 */
function Shell({ step, onClose, children }: { step: OnboardingStep; onClose: () => void; children: ReactNode }) {
  const desk = useDesktop();
  // Run alone from Progress, the chord step is the whole check: no step pills, and it isn't setup.
  const placing = useContext(Placing);
  const name = placing ? 'Chords you can play' : 'Set up Arpely';
  const steps = !placing && <Steps step={step} desk={desk} />;
  const closeName = placing ? 'Close' : 'Close setup';
  if (desk) {
    return (
      <div role="dialog" aria-modal="true" aria-label={name} data-setup className="fixed inset-0 z-50 flex flex-col bg-canvas text-label">
        <header className="grid h-16 shrink-0 grid-cols-[1fr_auto_1fr] items-center px-(--pad-desk-x)">
          <span className="flex items-center gap-2.5">
            <Logo size={30} />
            <Wordmark size={19} />
          </span>
          {steps || <span />}
          <span className="flex justify-end">
            <KeyHint label={closeName} keys={['Esc']} side="left">
              <button type="button" aria-label={closeName} onClick={onClose} className="press hover-fill grid size-11 place-items-center rounded-full text-label2">
                <X size={20} weight="bold" aria-hidden />
              </button>
            </KeyHint>
          </span>
        </header>
        {children}
      </div>
    );
  }
  return (
    <div role="dialog" aria-modal="true" aria-label={name} data-setup className="fixed inset-0 z-50 flex flex-col bg-canvas pt-[env(safe-area-inset-top)] text-label">
      <div className="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-3">
        <span className="pl-1">
          <Logo size={26} />
        </span>
        {steps || <span />}
        <button type="button" aria-label={closeName} onClick={onClose} className="press grid size-11 place-items-center justify-self-end rounded-full">
          <span className="grid size-8 place-items-center rounded-full bg-cell2 text-label2">
            <X size={16} weight="bold" aria-hidden />
          </span>
        </button>
      </div>
      {children}
    </div>
  );
}

/** A failed save of setup's progress, shown inline in whichever step is open. */
const SaveError = createContext<string | null>(null);

/** True when Progress's "Play what you know" runs the chord step alone to place you. */
const Placing = createContext(false);

/** One step inside the Shell: the title, the live stage, what sits under it and the actions. */
function Frame({ title, tip, actions, stage, children, below = 'mt-4', foot }: { title: string; tip?: string; actions: ReactNode; stage: ReactNode; children?: ReactNode; below?: string; foot?: ReactNode }) {
  const desk = useDesktop();
  const saveError = useContext(SaveError);
  // A flex gap, not margins: steps always pass invisible children (a live region, a portalled sheet),
  // which take no gap, so space appears only between things you can see. On desktop the top margin
  // waits for a visible child too: an empty flex box no longer collapses its margin into the actions'.
  const under = (children || saveError) && (
    <div className={`flex flex-col gap-3 ${desk ? 'has-[>:not(.sr-only)]:mt-6' : below}`}>
      {children}
      {saveError && <ErrLine>{saveError}</ErrLine>}
    </div>
  );
  if (desk) {
    return (
      <main className="thin-scroll grid min-h-0 flex-1 place-items-center overflow-y-auto px-(--pad-setup-x) pt-2 pb-10">
        <div className="grid w-full max-w-340 grid-cols-[minmax(--spacing(75),0.72fr)_minmax(0,1.28fr)] items-center gap-(--gap-setup)">
          <section className="relative min-w-0">
            <Title tip={tip} desk>
              {title}
            </Title>
            {under}
            <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
            {foot}
          </section>
          <section aria-label="Live" className="card-edge min-w-0 rounded-stage bg-cell">
            {stage}
          </section>
        </div>
      </main>
    );
  }
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-4">
        <Title tip={tip} desk={false}>
          {title}
        </Title>
        {stage}
        {under}
      </div>
      {foot}
      <div className="flex shrink-0 gap-3 px-5 pt-3 pb-[max(--spacing(6),env(safe-area-inset-bottom))]">{actions}</div>
    </>
  );
}

/** Enter continues on desktop; the hint shows only where the key works. */
function Continue({ label = 'Continue', children }: { label?: string; children: ReactNode }) {
  return useDesktop() ? (
    <KeyHint label={label} keys={['↵']}>
      {children}
    </KeyHint>
  ) : (
    children
  );
}

/** Setup's buttons: flat, and desktop's are the 44px subhead pill. On the phone they share the action bar; `wide` takes two shares (Start). */
function Btn({ className = '', wide = false, ...rest }: ComponentProps<typeof Button> & { wide?: boolean }) {
  const desk = useDesktop();
  return <Button flat size={desk ? 'desk' : 'md'} className={`${desk ? '' : wide ? 'flex-[2]' : 'flex-1'} ${className}`} {...rest} />;
}

/** The input the user chose in Settings, read ahead so a tap can start the mic without awaiting (iOS needs that). */
function useDeviceId() {
  const [id, setId] = useState<string | undefined>();
  useEffect(() => {
    let current = true;
    getPref('inputDeviceId').then(
      (v) => current && setId(v),
      // Unreadable storage means the browser's default input, which is what "unset" means too.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, []);
  return id;
}

/* ------------------------------------------------------------------ C1 play a string */

/** The open strings as the headstock labels them. */
const OPEN_NAMES = OPEN_STRINGS.map((s) => s.name);

function Marks({ n }: { n: number }) {
  return (
    <div className="flex justify-center gap-2.5" role="img" aria-label={`${Math.min(n, NOTES_NEEDED)} of ${NOTES_NEEDED} heard`}>
      {Array.from({ length: NOTES_NEEDED }, (_, i) => (
        <span key={i} className={`grid size-7 place-items-center rounded-full ${i < n ? 'bg-ok text-on-tint' : 'ghost-ring'}`}>
          {i < n && <Check size={15} weight="bold" aria-hidden />}
        </span>
      ))}
    </div>
  );
}

const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
const BLOCKED: ReadonlySet<InputState['status']> = new Set(['denied', 'unavailable', 'no-device', 'busy', 'failed']);

type NoteView = 'start' | 'requesting' | 'live' | 'impatient' | 'done' | 'blocked' | 'dozing';

function noteView(state: InputState, heard: number, waited: boolean): NoteView {
  if (heard >= NOTES_NEEDED) return 'done';
  if (BLOCKED.has(state.status)) return 'blocked';
  if (state.status === 'device-lost') return 'dozing';
  if (state.status === 'starting') return 'requesting';
  if (state.status === 'live') return waited ? 'impatient' : 'live';
  return 'start';
}

function NoteStep({ progress, save, onClose }: { progress: Progress; save: Save; onClose: () => void }) {
  const desk = useDesktop();
  // Same guitar as the tuner: the headstock picked there draws here (3 + 3 until chosen, or if unreadable).
  const [headstock, setHeadstock] = useState<HeadstockLayout>('3+3');
  useEffect(() => {
    getPref('tunerHeadstock').then((h) => h === 'inline' && setHeadstock('inline'), () => {});
  }, []);
  const state = useInputState();
  const level = useInputLevel();
  const deviceId = useDeviceId();
  const lease = useLease();
  const [heard, setHeard] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  // Which count the patience timer last ran out at: a new note restarts the wait.
  const [waitedAt, setWaitedAt] = useState<number | null>(null);
  const live = state.status === 'live';

  useHeardNotes(live, (midi) => {
    const string = OPEN_STRINGS.findIndex((s) => s.midi === midi);
    if (string < 0) return;
    setLit(string);
    setHeard((n) => n + 1);
  });

  useEffect(() => {
    if (!live || heard >= NOTES_NEEDED) return;
    const id = setTimeout(() => setWaitedAt(heard), PATIENCE_MS);
    return () => clearTimeout(id);
  }, [live, heard]);

  const view = noteView(state, heard, waitedAt === heard);
  const listen = () => void lease.start(deviceId);
  const next = () => save({ ...progress, step: 2, mic: heard > 0 });
  useShortcuts({ Enter: view === 'done' || view === 'start' ? (view === 'done' ? next : listen) : undefined, Escape: onClose }, { modal: true });

  const string = lit === null ? null : OPEN_STRINGS[lit];
  const dim = view === 'blocked' || view === 'dozing';
  const carryOn = (
    <Btn kind="tonal" onClick={next}>
      Carry on
    </Btn>
  );
  const actions =
    view === 'done' ? (
      <Continue>
        <Btn onClick={next} className={desk ? 'min-w-40' : ''}>
          Next
        </Btn>
      </Continue>
    ) : view === 'blocked' ? (
      <>
        {carryOn}
        <Btn onClick={listen}>Try again</Btn>
      </>
    ) : view === 'dozing' ? (
      <>
        {carryOn}
        <Btn onClick={listen}>
          <Microphone size={20} weight="fill" aria-hidden />
          Wake the microphone
        </Btn>
      </>
    ) : view === 'impatient' ? (
      carryOn
    ) : view === 'live' ? (
      <Btn kind="tonal" disabled className={desk ? 'min-w-40' : ''}>
        Next
      </Btn>
    ) : (
      <Continue label="Listen">
        <Btn onClick={listen} disabled={view === 'requesting'} className={desk ? 'min-w-40' : ''}>
          {view === 'requesting' ? (
            'Waiting for permission'
          ) : (
            <>
              <Microphone size={20} weight="fill" aria-hidden />
              Listen
            </>
          )}
        </Btn>
      </Continue>
    );

  const noteBox = (
    <span
      className={`num grid place-items-center font-bold ${desk ? 'size-(--setup-note) rounded-stage text-(length:--text-setup-note)' : 'size-16 rounded-2xl text-display-s'} leading-none ${string ? 'fx-land bg-ok-bg text-ok' : 'ghost-ring'}`}
      key={heard} aria-hidden={string ? undefined : true} // empty, it's a slot ringed like the marks under it: nothing to read until a string is heard
    >
      {string?.name}
    </span>
  );
  const meter = <LiveMeter level={dim ? null : level} tone={view === 'done' ? 'ok' : 'level'} bars={desk ? 32 : 16} height={desk ? 44 : 24} barWidth={desk ? 8 : 5} gap={desk ? 4 : 3} />;

  return (
    <Frame
      title="Play any open string"
      tip="Everything Arpely counts comes from what the microphone hears. When it can’t hear, drills still run on a timer, they just don’t score."
      actions={actions}
      foot={<SignInOffer desk={desk} />}
      stage={
        desk ? (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-6 p-(--pad-setup-note)">
            <Headstock names={OPEN_NAMES} layout={headstock} lit={lit} dim={dim} desk className="h-104 max-w-full" />
            <div className="flex flex-col items-center gap-6">
              {noteBox}
              <Marks n={heard} />
            </div>
            <div className="col-span-2 flex h-16 items-end justify-center border-t border-sep/70 pt-4">{meter}</div>
          </div>
        ) : (
          <>
            <GuitarTag line className="-mt-4 mb-3 justify-center" />
            {/* Keep the letters out of the note box's corner: the 3+3 gives up its column, the electric starts below. */}
            <div className={`relative ${headstock === '3+3' ? 'pr-18' : 'pt-9'}`}>
              <Headstock names={OPEN_NAMES} layout={headstock} lit={lit} dim={dim} desk={false} className={headstock === '3+3' ? 'w-52.5 max-narrow:ml-3 max-narrow:w-44' : 'w-full max-w-88'} />
              <div className="absolute top-2 right-0">{noteBox}</div>
            </div>
            <div className="mt-5 flex flex-col items-center gap-4">
              <Marks n={heard} />
              <div className="flex h-8 items-center">{meter}</div>
            </div>
          </>
        )
      }
    >
      {desk && <GuitarTag line />}
      {view === 'blocked' && (
        <ErrLine tip="Allow the microphone in your browser’s site settings, then try again. Carry on sets up without it: drills run on a timer.">
          {state.status === 'denied' ? 'Microphone blocked' : micSentence(state)}
        </ErrLine>
      )}
      {view === 'dozing' && <ErrLine tip="The browser stopped the microphone. Wake it, or carry on and set up without it.">The microphone went to sleep</ErrLine>}
      <SrLive>
        {view === 'done'
          ? 'Strings heard. Ready.'
          : string && heard > 0
            ? `Heard ${string.name}, your ${ORDINAL[string.string]} string. ${heard} of ${NOTES_NEEDED}.`
            : view === 'dozing'
              ? 'The microphone went to sleep.'
              : ''}
      </SrLive>
    </Frame>
  );
}

/* ------------------------------------------------------------------ C2 chords you know */

function StartAt({ at, onChange, desk }: { at: number; onChange: () => void; desk: boolean }) {
  return (
    <div role="group" aria-label="Where you start" className={`card-edge rounded-card bg-cell ${desk ? 'p-5' : 'mt-5 p-4'}`}>
      <div className="relative flex items-center justify-between px-1" aria-hidden>
        <span className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-cell2" />
        {MODULES.map((m) => (
          <span key={m.n} className={`relative grid place-items-center rounded-full ${m.n === at ? 'size-9 bg-tint text-on-tint' : m.n < at ? 'size-3 bg-ok' : 'size-3 bg-cell2 ring-2 ring-label3-graphic ring-inset'}`}>
            {m.n === at && <MapPin size={18} weight="fill" />}
          </span>
        ))}
      </div>
      <div className={`flex items-center gap-3 ${desk ? 'mt-4' : 'mt-3'}`}>
        <div className="min-w-0 flex-1">
          <div className="num text-footnote font-semibold text-tint-text">Module {at}</div>
          {/* Every title shares one cell, only the picked one seen: the card is as tall as the longest wraps, so picking never shifts it. */}
          <div className="grid text-body font-semibold text-balance">
            {MODULES.map((m) => (
              <span key={m.n} aria-hidden={m.n !== at || undefined} className={`col-start-1 row-start-1 self-start ${m.n === at ? '' : 'invisible'}`}>
                {m.title}
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={onChange}
          className={`press flex shrink-0 items-center rounded-full bg-cell2 px-3.5 text-subhead font-semibold ${desk ? 'hover-lift h-9 gap-2 whitespace-nowrap text-tint-text' : 'h-11 gap-1'}`}
        >
          Change
          <CaretDown size={14} weight="bold" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function ChordStep({ progress, save, onClose }: { progress: Progress; save: Save; onClose: () => void }) {
  const desk = useDesktop();
  const state = useInputState();
  const level = useInputLevel();
  const { up, refHz } = useGuitarPitch();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(progress.chords));
  const [heard, setHeard] = useState<ReadonlySet<string>>(() => new Set(progress.heard));
  const [override, setOverride] = useState<number | null>(progress.module);
  const [picking, setPicking] = useState(false);
  const proven = useRef(new ProvenChords());
  const live = state.status === 'live';

  useEffect(() => {
    if (!live) return;
    const hearer = micHearer(STARTER_CHORDS, { up, refHz });
    proven.current = new ProvenChords();
    return audioInput.onBlock((block, rate) => {
      const got = hearer.hear(block, rate).flatMap((h) => proven.current.take(h) ?? []);
      if (got.length) setHeard((h) => new Set([...h, ...got]));
    });
  }, [live, up, refHz]);

  const known = [...new Set([...chosen, ...heard])];
  const suggested = moduleForChords(known);
  const at = override ?? suggested;
  const keep = (step: OnboardingStep) => save({ ...progress, step, chords: [...chosen], heard: [...heard], module: override });
  const toggle = (c: string) => {
    if (!heard.has(c) && !chosen.has(c)) return setChosen((s) => new Set([...s, c]));
    // A heard chord is the mic's evidence; tapping it off removes that too, so "I can't play that" always wins.
    const without = (s: ReadonlySet<string>) => new Set([...s].filter((x) => x !== c));
    proven.current.twice.forget(c);
    for (const set of [setHeard, setChosen]) set(without);
  };
  const placing = useContext(Placing);
  useShortcuts({ Enter: () => !empty && keep(3), Escape: onClose }, { modal: true, enabled: !picking });
  // Setup reached this step through the note check; run alone, a mic that won't start has to say so here.
  const micDown = placing && BLOCKED.has(state.status);
  // Run alone, Done needs something to place you from: a course chord heard or tapped, or a module picked.
  const empty = placing && !known.some(taught) && override === null;

  return (
    <Frame
      title="Chords you can play"
      tip={`${desk ? 'Click' : 'Tap'} the shapes you can already play, or strum them and they light up. Arpely picks your starting module from them.`}
      actions={
        <>
          <Btn kind="tonal" onClick={() => keep(1)}>
            {placing ? 'Cancel' : 'Back'}
          </Btn>
          <Continue>
            <Btn onClick={() => keep(3)} disabled={empty} className={desk ? 'min-w-40' : ''}>
              {placing ? 'Done' : 'Next'}
            </Btn>
          </Continue>
        </>
      }
      stage={
        <div className={desk ? 'p-(--pad-setup-stage)' : ''}>
          {!desk && <GuitarTag line className="-mt-4 mb-3 justify-center" />}
          <ChordGrid on={chosen} heard={heard} toggle={toggle} desk={desk} />
          <div className={`flex items-center gap-4 text-footnote text-label2 ${desk ? 'mt-5 justify-between border-t border-sep/70 pt-4' : 'mt-3 justify-center'}`} aria-hidden>
            <span className={`flex items-center ${desk ? 'gap-5' : 'gap-4'}`}>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-swatch bg-tint" />
                tapped
              </span>
              <span className="flex items-center gap-1.5">
                <Ear size={desk ? 15 : 14} weight="fill" className="text-ok" />
                heard
              </span>
            </span>
            {/* The third key is always there, as designed; it only claims to listen while the mic is live. */}
            <span className={`flex items-center ${desk ? 'gap-2' : 'gap-1.5'}`}>
              <LiveMeter level={live ? level : null} bars={desk ? 12 : 5} height={desk ? 20 : 14} barWidth={desk ? 4 : 3} gap={desk ? 2 : 1.5} />
              {live ? 'listening' : 'mic off'}
            </span>
          </div>
          {!desk && <StartAt at={at} onChange={() => setPicking(true)} desk={false} />}
        </div>
      }
    >
      {desk && <GuitarTag line />}
      {desk && <StartAt at={at} onChange={() => setPicking(true)} desk />}
      {micDown && (
        <ErrLine tone="warn" tip={micSentence(state)}>
          Mic off: tap the chords you play
        </ErrLine>
      )}
      <ModulePicker
        key={String(picking)}
        open={picking}
        at={at}
        suggested={suggested}
        onClose={() => setPicking(false)}
        onPick={(n) => {
          setOverride(n === suggested ? null : n);
          setPicking(false);
        }}
      />
      <SrLive>{heard.size ? `Heard ${[...heard].join(', ')}. Starting at Module ${at}.` : ''}</SrLive>
    </Frame>
  );
}

/* ------------------------------------------------------------------ C3 first session */

function ReadyStep({ progress, save, onClose }: { progress: Progress; save: Save; onClose: () => void }) {
  const desk = useDesktop();
  const n = progress.module ?? moduleForChords([...progress.chords, ...progress.heard]);
  // Ids are made once, so the plan that is shown is the plan that is saved.
  const [plan] = useState<Task[]>(() => starterPlan(n));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mic = progress.mic;
  const lease = useLease();
  useOpening(plan[0]);

  const begin = () => {
    if (busy) return;
    setBusy(true);
    // Before the write: finishing setup closes it, and closing it turns the mic off.
    lease.keep();
    const name = `Module ${n}`;
    library.createRoutine({ name, chords: chordsBy(n), tasks: plan, known: [...new Set([...progress.chords, ...progress.heard])] }, true).then(
      (routineId) => {
        setSessionPlan({ mode: 'coached', routineId, routineName: name, tasks: plan, createdAt: Date.now() });
        navigate(ROUTES.practice.path);
      },
      (err: unknown) => {
        lease.keep(false);
        setBusy(false);
        setError(storageSentence(err, 'Your first routine'));
      },
    );
  };
  useShortcuts({ Enter: begin, Escape: onClose }, { modal: true });

  return (
    <Frame
      title="Your first session"
      below="mt-3"
      actions={
        <>
          <Btn kind="tonal" onClick={() => save({ ...progress, step: 2 })}>
            Back
          </Btn>
          <Continue label="Start">
            <Btn onClick={begin} disabled={busy} wide className={desk ? 'min-w-48' : ''}>
              <Play size={18} weight="fill" aria-hidden />
              Start
            </Btn>
          </Continue>
        </>
      }
      stage={
        <div className={desk ? 'p-(--pad-setup-stage)' : ''}>
          <PlanPreview plan={plan} mic={mic} desk={desk} wide />
        </div>
      }
    >
      {!mic && (
        <ErrLine tone="warn" tip="Without the microphone, counted blocks become ticks on your word. Turn it on in Settings any time.">
          Mic off: you tick blocks yourself
        </ErrLine>
      )}
      {error && <ErrLine>{error}</ErrLine>}
    </Frame>
  );
}

/* ------------------------------------------------------------------ flow */

/**
 * First-run setup, C1 to C3. Progress is saved at each step so a reload resumes where it was;
 * closing it leaves Today's empty state, from which a routine can still be made or imported. With `place`, Progress
 * runs the chord step alone to place you on the course, and nothing of setup is saved.
 */
export default function Onboarding({ place }: { place?: { close: () => void } }) {
  const s = useLibrary();
  const placing = place !== undefined;
  // Run from Progress, the check starts clean and saves nothing of setup: that progress belongs to first run.
  const progress = placing ? PLACING : (s.onboarding ?? FRESH);
  // Done, Cancel and Escape can land twice (a double tap, a held key); the check closes once.
  const closed = useRef(false);
  const leave = () => {
    if (closed.current) return;
    closed.current = true;
    place?.close();
  };
  const [error, setError] = useState<string | null>(null);
  const lease = useMicLease();

  // Setup is a full-screen dialog: the app behind it is inert while it is open, and focus goes
  // back to where it was (or to Today's first control) when it closes.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const release = holdInert(document.getElementById('root'));
    return () => {
      release();
      returnFocus(opener);
    };
  }, []);

  // Setup opens on what asks to be read first (the account line back from its hold), else its title; steps on the title.
  // Keyed on the step it last placed, so StrictMode's replayed open lands the same way.
  const placed = useRef<typeof progress.step | null>(null);
  useEffect(() => {
    const setup = document.querySelector<HTMLElement>('[data-setup]');
    const first = placed.current === null || placed.current === progress.step ? setup?.querySelector<HTMLElement>('[data-focus-first]') : null;
    placed.current = progress.step;
    (first ?? setup?.querySelector<HTMLElement>('h1'))?.focus();
  }, [progress.step]);

  // Run alone there's no note check to turn the mic on: like the tuner, it listens from the moment it opens.
  useEffect(() => {
    if (!placing) return;
    void getPref('inputDeviceId').then(
      (id) => lease.start(id),
      () => lease.start(),
    );
  }, [placing, lease]);

  /** Places you as a claim does (placedChords). */
  const writing = useRef(false);
  const placeFrom = (p: Progress) => {
    if (writing.current || closed.current) return;
    writing.current = true;
    library.setKnownChords((st) => placedChords(knownChordsOf(st), p)).then(leave, (err: unknown) => {
      writing.current = false;
      setError(storageSentence(err, 'Your modules'));
    });
  };
  const save: Save = placing
    ? (next) => (next.step === 3 ? placeFrom(next) : leave())
    : (next) =>
        void library.setOnboarding(next).then(
          () => setError(null),
          (err: unknown) => setError(storageSentence(err, 'Setup')),
        );
  const close = () => (placing ? leave() : save({ ...progress, status: 'dismissed' }));
  const Step = placing || progress.step === 2 ? ChordStep : progress.step === 1 ? NoteStep : ReadyStep;

  return createPortal(
    <Lease.Provider value={lease}>
      <Placing.Provider value={placing}>
        <SaveError.Provider value={error}>
          <Shell step={progress.step} onClose={close}>
            <Step key={progress.step} progress={progress} save={save} onClose={close} />
          </Shell>
        </SaveError.Provider>
      </Placing.Provider>
    </Lease.Provider>,
    document.body,
  );
}
