/* Filming a session: "Film today?" when the schedule says so, then a REC pill in the
   drill header for as long as the camera rolls. The clip is kept when the session ends or the pill is
   tapped; a failed save says so and never touches the practice itself. */
import { createContext, use, useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cameras, cameraTrouble, film, openCamera, schedulePref, skippedPref, stopCamera, type Take } from '../app/camera';
import { useShortcuts } from '../app/shortcuts';
import type { SessionPlan } from '../plan/session';
import { clipTrouble } from '../store/clipTrouble';
import { asksToFilm } from '../store/filmSchedule';
import { library, useLibrary } from '../store/library';
import { dateKey } from '../store/model';
import { Button } from '../ui/Button';
import { ArrowClockwise, Camera, CameraSlash, Check, Lock, Record, VideoCamera, WarningCircle, X } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { KeyHint } from '../ui/Kbd';
import { useDesktop } from '../ui/media';
import { Overlay } from '../ui/parts';

/** `stop` resolves true once the clip is kept, false when it couldn't be (the notice is up). */
type Rolling = { seconds: number; saving: boolean; stop: () => Promise<boolean> };
/** The take in progress, for the header's pill; null while nothing films. */
const RecContext = createContext<Rolling | null>(null);
export const useRec = () => use(RecContext);

/** Song sessions file their clips under Songs; everything else is technique footage. */
export const laneOf = (plan: SessionPlan) => (plan.tasks.some((t) => t.drill === 'song') ? ('songs' as const) : undefined);

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** The pill: tapping it stops filming; the running time is the proof it is alive. Coloured --rec, never the tint. */
export function RecPill({ rec }: { rec: Rolling }) {
  const t = clock(rec.seconds);
  // While the clip is being kept the pill stays, dot still, so a second press has something to land on.
  return (
    <button type="button" disabled={rec.saving} onClick={() => void rec.stop()} aria-label={rec.saving ? 'Saving recording' : `Recording, ${t}. Stop recording`} className="press flex h-11 shrink-0 items-center disabled:opacity-60">
      <span className="flex h-8 items-center gap-1.5 rounded-full bg-rec px-3 text-footnote font-bold text-white shadow-md shadow-rec/30">
        <Record size={12} weight="fill" className={rec.saving ? '' : 'fx-rec'} aria-hidden />
        REC
        <span className="num font-semibold opacity-90">{t}</span>
      </span>
    </button>
  );
}

/** Wraps a session: asks to film when the schedule says so, and films until the session closes. */
export function Filming({ plan, children }: { plan: SessionPlan; children: ReactNode }) {
  const { film: filmPref, status } = useLibrary();
  const schedule = schedulePref.use();
  const skipped = skippedPref.use();
  // Nothing is asked on the fallbacks: a stored "Manual" must not flash the sheet while it loads.
  const scheduleKnown = schedulePref.useKnown();
  const skippedKnown = skippedPref.useKnown();
  const known = status === 'ready' && scheduleKnown && skippedKnown;
  const [answered, setAnswered] = useState(false);
  const [opened] = useState(() => new Date());
  const asking = known && !answered && asksToFilm(filmPref === 'on', schedule, skipped, opened);
  const [rec, setRec] = useState<{ take: Take; started: number } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [stopped, setStopped] = useState<string | null>(null);
  const live = useRef<{ take: Take; stream: MediaStream; started: number } | null>(null);
  const mounted = useRef(true);
  // The save in flight: every stop while it runs waits on the same one, so a second Close can't skip it.
  const saving = useRef<Promise<boolean> | null>(null);
  const [held, setHeld] = useState(false);
  const lane = laneOf(plan);

  const keep = (): Promise<boolean> => {
    if (saving.current) return saving.current;
    const now = live.current;
    live.current = null;
    setRec(null);
    if (!now) return Promise.resolve(true);
    setHeld(true);
    const done = save(now).finally(() => {
      saving.current = null;
      if (mounted.current) setHeld(false);
    });
    saving.current = done;
    return done;
  };

  const save = async (now: { take: Take; stream: MediaStream; started: number }) => {
    try {
      const video = await now.take.finish();
      await library.keepClip({ id: crypto.randomUUID(), check: crypto.randomUUID(), at: Date.now(), view: 0, seconds: Math.round((Date.now() - now.started) / 1000), video, ...(lane && { lane }) });
      return true;
    } catch (e) {
      // Leaving mid-take has no screen left to say it on, so the console is the only place it can go.
      if (!mounted.current) {
        console.error('Clip not kept', e);
        return false;
      }
      setStopped(clipTrouble(e));
      return false;
    } finally {
      stopCamera(now.stream);
    }
  };

  const end = useEffectEvent(() => void keep());
  // The summary stops the take while this is still mounted (useRec); leaving the route mid-take keeps it here.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      end();
    };
  }, []);

  useEffect(() => {
    if (!rec) return;
    const tick = () => setSeconds(Math.floor((Date.now() - rec.started) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    // A camera that goes away mid-take (unplugged, permission revoked) ends the take with what it has.
    const track = live.current?.stream.getVideoTracks()[0];
    track?.addEventListener('ended', end);
    return () => {
      clearInterval(id);
      track?.removeEventListener('ended', end);
    };
  }, [rec]);

  const start = (stream: MediaStream) => {
    try {
      const take = film(stream);
      const started = Date.now();
      live.current = { take, stream, started };
      setRec({ take, started });
      setAnswered(true);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  };
  const notToday = () => {
    setAnswered(true);
    skippedPref.set(dateKey(opened)).catch((e: unknown) => console.error('Skip not saved', e));
  };

  return (
    <RecContext value={rec || held ? { seconds, saving: held, stop: keep } : null}>
      {children}
      {asking && <FilmAsk onFilm={start} onSkip={notToday} />}
      {stopped && <RecStopped text={stopped} onDismiss={() => setStopped(null)} />}
    </RecContext>
  );
}

/** "Film today?": the live camera to frame with, which camera, and the promise the clip stays here. */
function FilmAsk({ onFilm, onSkip }: { onFilm: (s: MediaStream) => string | null; onSkip: () => void }) {
  const desk = useDesktop();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [list, setList] = useState<{ id: string; name: string }[]>([]);
  const [pick, setPick] = useState<string | undefined>();
  const [failed, setFailed] = useState<string | null>(null);
  const handed = useRef(false);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let gone = false;
    let s: MediaStream | null = null;
    openCamera(pick)
      .then(async (opened) => {
        if (gone) return stopCamera(opened);
        s = opened;
        setStream(opened);
        setList(await cameras());
      })
      .catch(async (e: unknown) => {
        if (gone) return;
        setStream(null);
        setFailed(cameraTrouble(e));
        // Another camera may still open (the busy one is often the built-in), so the choice stays.
        setList(await cameras().catch(() => []));
      });
    return () => {
      gone = true;
      // Handed over to the take: filming owns the camera now.
      if (s && !handed.current) stopCamera(s);
    };
  }, [pick]);
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);

  const choose = (id: string | undefined) => {
    // The old stream stops in the effect's cleanup; dropping it here keeps Film off a dead camera.
    setStream(null);
    setFailed(null);
    setPick(id);
  };
  const go = () => {
    // Same rule as the button's disabled state, so Enter can't act while the camera is still opening.
    if (!stream && !failed) return;
    // A new value reopens the camera; '' and undefined both mean the front one.
    if (!stream || failed) return choose(pick === undefined ? '' : undefined);
    handed.current = true;
    const err = onFilm(stream);
    if (err) {
      handed.current = false;
      setFailed(err);
    }
  };
  useShortcuts({ Enter: go }, { enabled: desk });

  const live = stream?.getVideoTracks()[0]?.getSettings().deviceId;
  // Before permission some browsers report every camera with an empty id, so rows are told apart by name too.
  const key = (c: { id: string; name: string }) => c.id || c.name;
  // The ticked row: the camera actually open, else the one asked for, else the first (the front one).
  const on = list.find((c) => c.id && c.id === live) ?? list.find((c) => c.id && c.id === pick) ?? list[0];
  const active = on && key(on);
  // One Tab stop for the group; arrows move the choice, as a radio group's do.
  const arrow = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step || !on) return;
    e.preventDefault();
    const i = (list.indexOf(on) + step + list.length) % list.length;
    const next = list[i] as (typeof list)[number];
    // Without ids (before permission) there's nothing to switch to, so focus stays on the ticked row.
    if (!next.id) return;
    (e.currentTarget.children[i] as HTMLElement | undefined)?.focus();
    if (key(next) !== active) choose(next.id);
  };
  const preview = (
    <div className="relative aspect-video w-full overflow-hidden rounded-card bg-cam">
      {stream && !failed && <video ref={video} autoPlay muted playsInline aria-label="Camera preview" className="fx-fade absolute inset-0 size-full -scale-x-100 object-cover" />}
      {failed && (
        <span className="absolute inset-0 grid place-items-center text-on-lane/80">
          <CameraSlash size={36} weight="bold" aria-hidden />
        </span>
      )}
    </div>
  );
  const picker = list.length > 0 && (
    <div role="radiogroup" aria-label="Camera" onKeyDown={arrow} className="overflow-hidden rounded-card bg-cell [&>*+*]:border-t [&>*+*]:border-sep">
      {list.map((c) => (
        <button key={key(c)} type="button" role="radio" aria-checked={key(c) === active} tabIndex={key(c) === active ? 0 : -1} onClick={() => key(c) !== active && choose(c.id)} className="hover-fill flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
          <Camera size={20} className="text-label2" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-body font-medium leading-tight">{c.name}</span>
          <span className="grid size-6 shrink-0 place-items-center text-tint-text">{key(c) === active && (failed ? <CameraSlash size={20} weight="bold" className="text-bad" aria-hidden /> : <Check size={20} weight="bold" aria-hidden />)}</span>
        </button>
      ))}
    </div>
  );
  const trouble = failed && (
    <div role="alert" className="rounded-card bg-cell p-4 shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--bad)_45%,transparent)]">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-bad/12 text-bad">
          <CameraSlash size={20} weight="bold" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 pt-1.5">
          <div className="text-body font-semibold leading-snug">Camera didn’t open</div>
          <div className="mt-1 text-subhead leading-snug text-label2">{failed}</div>
        </div>
      </div>
    </div>
  );
  const kept = (
    <div className="flex items-center gap-2 px-1 text-subhead text-label2">
      <Lock size={16} aria-hidden />
      Kept on this device
    </div>
  );
  const filmLabel = failed ? (
    <>
      <ArrowClockwise size={18} weight="bold" aria-hidden />
      Try again
    </>
  ) : (
    <>
      <Record size={18} weight="fill" aria-hidden />
      Film
    </>
  );
  const lead = (
    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-rec/12 text-rec">
      <VideoCamera size={26} weight="fill" aria-hidden />
    </span>
  );

  if (desk) {
    return (
      <Overlay
        open
        onClose={onSkip}
        title="Film today?"
        size="lg"
        lead={lead}
        footer={
          <>
            <span className="mr-auto">{kept}</span>
            <KeyHint label="Not today" keys={['Esc']}>
              <Button kind="line" size="desk" onClick={onSkip}>Not today</Button>
            </KeyHint>
            <KeyHint label={failed ? 'Try again' : 'Film'} keys={['↵']}>
              <Button size="desk" className="min-w-33" onClick={go} disabled={!stream && !failed}>{filmLabel}</Button>
            </KeyHint>
          </>
        }
      >
        <div className="grid grid-cols-[3fr_2fr] gap-5 px-6 pt-1 pb-5">
          {preview}
          <div className="space-y-3">
            {picker}
            {trouble}
          </div>
        </div>
      </Overlay>
    );
  }
  return (
    <Overlay open onClose={onSkip} title="Film today?" bare>
      <div className="space-y-3">
        <div className="mb-4 flex items-center gap-3">
          {lead}
          <h2 className="flex-1 text-title2 font-bold">Film today?</h2>
        </div>
        {preview}
        {picker}
        {trouble}
        {kept}
        <div className="flex gap-3 pt-1">
          <Button kind="line" className="flex-1" onClick={onSkip}>Not today</Button>
          <Button className="flex-1" onClick={go} disabled={!stream && !failed}>{filmLabel}</Button>
        </div>
      </div>
    </Overlay>
  );
}

/** The take ended without a clip: says so over the drill, which keeps going underneath. */
function RecStopped({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  const desk = useDesktop();
  return (
    <div role="alert" className={`b3-in fixed z-30 ${desk ? 'top-4 right-6 w-100' : 'inset-x-3 top-[max(env(safe-area-inset-top),0.5rem)]'}`}>
      <div className="flex items-center gap-3 rounded-card bg-cell p-3 pl-4 shadow-xl ring-1 ring-sep">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-bad/12 text-bad">
          <WarningCircle size={20} weight="bold" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 items-center text-body leading-snug font-semibold">
          Recording stopped
          <InfoTip text={text} />
        </div>
        <button type="button" aria-label="Dismiss" onClick={onDismiss} className="press grid size-11 shrink-0 place-items-center rounded-full text-label2">
          <X size={20} weight="bold" aria-hidden />
        </button>
      </div>
    </div>
  );
}
