import { memo, useEffect, useRef, useState } from 'react';
import {
  ArrowClockwise,
  ArrowDown,
  ArrowUp,
  CaretRight,
  CaretUpDown,
  Check,
  CircleNotch,
  GearSix,
  Microphone,
  MicrophoneSlash,
  TextAa,
  WaveTriangle,
  CaretLeft,
} from '../ui/icons';
import { backOr, cameFrom, ROUTES } from '../app/router';
import { useKeepAwake } from '../app/keepAwake';
import { useInputLevel, useInputState, useMicLease } from '../audio/browser';
import type { InputState } from '../audio/input';
import { usePitchFrames } from '../audio/pitch';
import { usePitchRecord } from '../audio/pitchRecord';
import { micShort } from '../app/mic';
import { useCapo } from '../app/utilities';
import { useShortcuts } from '../app/shortcuts';
import { getPref } from '../store/prefs';
import { Button } from '../ui/Button';
import { LiveMeter } from '../ui/feedback';
import { InfoTip } from '../ui/InfoTip';
import { Plaque } from '../ui/Plaque';
import { KeyHint } from '../ui/Kbd';
import { useDesktop } from '../ui/media';
import { PaneHeader } from '../ui/panes';
import { Overlay, Stepper } from '../ui/parts';
import { Seg } from '../ui/Seg';
import { Dial, useCents } from './dial';
import { Gauge } from './Gauge';
import { NO_MIC } from './noMic';
import { PegBoard, type Peg } from './PegBoard';
import { SettingPills, TuningPill } from './SettingPills';
import { chooseHeadstock, chooseRef, chooseTuning, chooseUnits, useTunerPrefs } from '../app/tunerPrefs';
import { allTuned, pin as pinString, refCentsOf, REF_MAX, REF_MIN, shownOff, startTuner, step, tuningLetters, type Headstock as HeadstockLayout, type Reading, type TunerState, type Units } from './tuning';
import { TUNINGS, type Tuning } from '../audio/tunings';

/* The tuner. One signal for direction: the needle,
   a ♭/♯ disc and the peg verb, all in the tint; green only inside ±5¢. Never red: flat isn't an error. */

type Mode = 'auto' | 'string';
const MODES = [
  { value: 'auto', label: 'Auto' },
  { value: 'string', label: 'Per string' },
] as const;

const HEADSTOCKS = [
  { value: '3+3', label: '3 + 3' },
  { value: 'inline', label: '6 in line' },
] as const;

/** One microphone, so one reading. */
const dial = new Dial();

/** "A" with a small "2": the letter carries the note, the octave only tells two E strings apart. */
function NoteName({ name, className = '', small = 'text-[0.5em] text-label2' }: { name: string; className?: string; small?: string }) {
  return (
    <span className={className}>
      {name.slice(0, -1)}
      <span className={small}>{name.at(-1)}</span>
    </span>
  );
}

function Readout({ band, steady, units, desk }: { band: boolean; steady: boolean; units: Units; desk: boolean }) {
  const cents = useCents(dial);
  const flat = cents < 0;
  const off = Math.abs(shownOff(cents, units));
  // Inside the band the check shows at once but dimmed, and firms up only when the reading is steady:
  // instant, but it never says "In tune" for a needle swinging through 0.
  if (band) {
    return (
      <div
        className={`${desk ? 'mt-4 h-9 text-title1' : 'mt-2 text-title2 compact-phone:mt-0'} flex items-center justify-center gap-2 font-bold text-ok`}
        role="status"
        aria-live="polite"
      >
        <span className={`grid place-items-center rounded-full bg-ok text-canvas transition-opacity duration-(--dur-fast) ease-(--ease-out) ${desk ? 'size-9' : 'size-8'} ${steady ? '' : 'opacity-50'}`}>
          <Check size={desk ? 22 : 20} weight="bold" aria-hidden />
        </span>
        {steady && <span className="sr-only">In tune</span>}
      </div>
    );
  }
  return (
    <div className={`${desk ? 'mt-4' : 'mt-2 compact-phone:mt-0'} flex items-center justify-center gap-3`} role="status" aria-live="polite">
      <span className={`num flex items-center gap-1.5 font-bold text-tint-text ${desk ? 'h-9.5 text-title1' : 'h-8.5 text-title2'}`}>
        <span className={`grid place-items-center rounded-full bg-tint/15 text-title3 leading-none ${desk ? 'size-9' : 'size-8'}`} aria-hidden>
          {flat ? '♭' : '♯'}
        </span>
        {/* Plain digits: this number changes faster than a roll can finish. */}
        <span>{units === 'cents' ? `${off}¢` : off}</span>
        <span className="sr-only">{flat ? 'flat, tune up' : 'sharp, tune down'}</span>
      </span>
      {/* The arrow is the instruction: which way to turn the pitch, no words needed. */}
      <span className={`grid place-items-center rounded-full bg-tint text-on-tint ${desk ? 'size-9' : 'size-8'}`} aria-hidden>
        {flat ? <ArrowUp size={desk ? 20 : 18} weight="bold" /> : <ArrowDown size={desk ? 20 : 18} weight="bold" />}
      </span>
    </div>
  );
}

/** Safari keeps the mic switch behind aA; elsewhere it sits in the address bar, which the fix line names.
    Phones get the steps too: on iPhone every browser is Safari underneath and shows the same aA menu. */
const SAFARI_UA = typeof navigator !== 'undefined' && /Safari\//.test(navigator.userAgent) && !/Chrom|CriOS|FxiOS|Android|Edg\//.test(navigator.userAgent);

function SafariSteps({ desk }: { desk: boolean }) {
  // Under 360px, and in half a phone's side, the row only fits as aA's glyph and the two words: the aA icon is the button's own face,
  // and the words are what Safari's menu says.
  const steps = [
    { icon: <TextAa size={20} weight="bold" />, text: <span className="max-narrow:sr-only sideways:sr-only">aA</span>, key: 'aA' },
    { icon: <GearSix size={20} className="max-narrow:hidden sideways:hidden" />, text: 'Website Settings', key: 'settings' },
    { icon: <Microphone size={20} weight="fill" className="max-narrow:hidden sideways:hidden" />, text: 'Allow', key: 'allow' },
  ];
  return (
    <ol className={`flex items-center justify-center ${desk ? 'mt-5 gap-2' : 'mt-4 gap-1.5 compact-phone:mt-2 max-narrow:gap-1 sideways:gap-1'}`} aria-label="In Safari: tap aA, then Website Settings, then set Microphone to Allow">
      {steps.map((s, i) => (
        <li key={s.key} className={`flex items-center ${desk ? 'gap-2' : 'gap-1.5 max-narrow:gap-1 sideways:gap-1'}`}>
          <span className={`flex items-center gap-1.5 rounded-xl bg-cell2 font-semibold ${desk ? 'h-12 px-4 text-callout' : 'h-11 px-3 text-subhead compact-phone:h-auto compact-phone:min-h-9 compact-phone:py-1 compact-phone:leading-tight max-narrow:whitespace-nowrap max-narrow:px-2 max-narrow:text-footnote sideways:whitespace-nowrap sideways:px-2 sideways:text-footnote'}`}>
            {s.icon}
            {s.text}
          </span>
          {i < steps.length - 1 && <CaretRight size={desk ? 16 : 14} weight="bold" className="text-label3 flat-phone:hidden" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

const WAITING = new Set<InputState['status']>(['prompt', 'starting', 'off']);

/** Mic states take the gauge's place at the same size, so nothing jumps when the mic comes back. */
function MicPanel({ state, desk, retry }: { state: InputState; desk: boolean; retry: () => void }) {
  const safari = SAFARI_UA; // iPhone and Mac Safari: Android browsers have no aA menu.
  const waiting = WAITING.has(state.status);
  const blocked = state.status === 'denied';
  const cause = waiting ? undefined : NO_MIC[state.status];
  const title = waiting ? 'Allow microphone' : (cause?.title ?? micShort(state));
  const icon = waiting ? <CircleNotch size={desk ? 34 : 26} weight="bold" className="animate-spin motion-reduce:animate-none" /> : <MicrophoneSlash size={desk ? 36 : 26} weight={blocked ? 'fill' : 'regular'} />;
  const fix = blocked && safari ? 'Arpely needs mic permission. In Safari:' : cause?.fix; // Safari: its own steps follow.
  return (
    <section
      className={`flex flex-col items-center justify-center rounded-panel bg-cell text-center ${desk ? 'min-h-0 px-8 py-6' : 'min-h-72.5 px-5 py-6 compact-phone:min-h-(--tuner-stage-compact) compact-phone:px-4 compact-phone:py-2.5 sideways:px-2'}`}
      role={waiting ? 'status' : 'alert'}
    >
      {/* A compact phone sets the icon beside the title, so the fix and Try again fit in the gauge's height and
          the pegs stay above the tab bar, as they do with the mic on. */}
      <div className="contents compact-phone:flex compact-phone:items-center compact-phone:gap-2.5">
        <span className={`grid place-items-center rounded-full ${blocked ? 'bg-bad/12 text-bad' : 'bg-cell2 text-label2'} ${desk ? 'size-(--tuner-icon)' : 'size-14 compact-phone:size-9 compact-phone:[&>svg]:size-5'}`} aria-hidden>
          {icon}
        </span>
        <h2 className={`font-bold ${desk ? 'mt-4 text-title2' : 'mt-3 text-title3 compact-phone:mt-0 compact-phone:text-body compact-phone:text-left'}`}>{title}</h2>
      </div>
      {fix && <p className={`max-w-90 text-label2 ${desk ? 'mt-2 text-callout' : 'mt-1.5 text-subhead compact-phone:mt-1 compact-phone:text-footnote'}`}>{fix}</p>}
      {blocked && safari && <SafariSteps desk={desk} />}
      {!waiting && state.status !== 'unavailable' && (
        <div className={desk ? 'mt-6' : 'mt-5 compact-phone:mt-3 flat-phone:mt-2'}>
          <KeyHint label={desk ? 'Try again' : undefined} keys={desk ? ['R'] : undefined}>
            <Button onClick={retry} className="compact-phone:h-11 compact-phone:text-subhead">
              <ArrowClockwise size={18} weight="bold" aria-hidden />
              Try again
            </Button>
          </KeyHint>
        </div>
      )}
    </section>
  );
}

/** The gauge with the note and its readout; in silence after all six settle, one big check. */
function Stage({ tuner, tuning, units, desk }: { tuner: TunerState; tuning: Tuning; units: Units; desk: boolean }) {
  const done = tuner.now === null && !tuner.crowded && allTuned(tuner);
  const glyph = desk ? 'text-(length:--tuner-glyph) leading-none -mt-2' : 'text-(length:--glyph-note) short-phone:text-(length:--glyph-note-short) compact-phone:text-(length:--glyph-note-compact) leading-none';
  const big = desk ? 'size-(--tuner-icon) -mt-2' : 'size-26 short-phone:size-20 compact-phone:size-14 mt-1 compact-phone:mt-0';
  // A compact phone sets the note beside its readout: one row instead of two buys the guitar its room.
  const row = desk ? 'contents' : 'flex flex-col items-center compact-phone:h-(--glyph-note-compact) compact-phone:flex-row compact-phone:gap-4';
  return (
    <section className={`flex flex-col items-center rounded-panel bg-cell text-center ${desk ? 'min-h-0 justify-center px-8 py-6 [container-type:size]' : 'px-5 py-4 short-phone:py-3 compact-phone:py-2.5'}`} aria-label="Pitch">
      {/* Phone: a slightly smaller gauge buys the room for all six pegs above the tab bar. */}
      <div className={`w-full ${desk ? 'max-w-(--tuner-gauge)' : 'max-w-76 short-phone:max-w-64 compact-phone:max-w-(--tuner-gauge-compact)'}`}>
        <Gauge dial={dial} blank={!done && tuner.cents === null} band={done || tuner.inBandSince !== null} steady={done || tuner.steady} />
      </div>
      <div className={row}>
        {tuner.crowded ? (
          <>
            <span className={`rounded-face font-bold text-label3 ${glyph}`} aria-hidden>
              ?
            </span>
            <div className={`flex items-center justify-center gap-2 font-semibold text-label2 ${desk ? 'mt-4 h-9 text-title3' : 'mt-2 h-8 text-body compact-phone:mt-0 compact-phone:whitespace-nowrap'}`} role="status" aria-live="polite">
              <WaveTriangle size={desk ? 24 : 20} weight="bold" aria-hidden />
              One string at a time
            </div>
          </>
        ) : done ? (
          <>
            <span className={`flex items-center justify-center ${big}`}>
              {/* The ring box sets the drawn size (CSS); `size` only picks the emblem scale, full size above 48. */}
              <Plaque art="tuned" size={88} className="fx-pop h-full w-auto" />
            </span>
            {desk && <div className="mt-4 h-9" />}
            <div className="sr-only" role="status" aria-live="polite">
              All six strings in tune
            </div>
          </>
        ) : tuner.now !== null && tuner.cents !== null ? (
          <>
            <NoteName name={tuning.strings[tuner.now] ?? ''} className={`rounded-face font-bold ${glyph}`} />
            <Readout band={tuner.inBandSince !== null} steady={tuner.steady} units={units} desk={desk} />
          </>
        ) : (
          // Silence: the place the note will take, so the first pluck doesn't push the page down.
          <>
            <span className={`rounded-face font-bold text-label3 ${glyph}`} aria-hidden>
              –
            </span>
            <div className={`flex items-center justify-center gap-2 font-semibold text-label2 ${desk ? 'mt-4 h-9 text-title3' : 'mt-2 h-8 text-body compact-phone:mt-0'}`} role="status" aria-live="polite">
              <Microphone size={desk ? 24 : 20} weight="bold" aria-hidden />
              Play one string
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function TuningMenu({ open, onClose, tuning, refHz, units, headstock, onTuning, onRef, desk }: { open: boolean; onClose: () => void; tuning: Tuning; refHz: number; units: Units; headstock: HeadstockLayout; onTuning: (t: Tuning) => void; onRef: (hz: number) => void; desk: boolean }) {
  const precise = units === 'cents';
  // GuitarTuna's tenths read faster at a glance; cents is the finer scale for setups and intonation.
  const unitsRow = (
    <button type="button" role="switch" aria-checked={precise} onClick={() => chooseUnits(precise ? 'tenths' : 'cents')} className="hover-fill mt-5 flex min-h-13 w-full items-center gap-3 rounded-card bg-cell px-4 py-2 text-left">
      <span className="flex-1 text-body">Precise (cents)</span>
      <span aria-hidden className={`flex h-6 w-10 shrink-0 rounded-full p-0.5 ${precise ? 'justify-end bg-tint' : 'bg-label3/70'}`}>
        <span className="block size-5 rounded-full bg-knob shadow-sm" />
      </span>
    </button>
  );
  const ref = (
    <div className={`flex items-center ${desk ? 'w-full justify-between gap-3' : 'mt-1.5 justify-between rounded-card bg-cell p-2 pl-4'}`}>
      {desk ? (
        <span className="flex items-center gap-1 text-subhead font-semibold text-label2">
          Reference
          <InfoTip text="Match an orchestra or a recording tuned off 440. Most music uses 440." />
        </span>
      ) : (
        <span className="num text-title3 font-bold">A4</span>
      )}
      <Stepper label="reference pitch" value={refHz} min={REF_MIN} max={REF_MAX} unit="Hz" format={(v) => (desk ? `A4 = ${v}` : v)} onChange={onRef} />
    </div>
  );
  return (
    <Overlay open={open} onClose={onClose} title="Tuning" size="sm" footer={desk ? ref : undefined}>
      <div className={desk ? 'px-6 pt-1 pb-6' : 'px-4 pb-8'}>
        <div role="radiogroup" aria-label="Tuning" className="overflow-hidden rounded-card bg-cell [&>*+*]:border-t [&>*+*]:border-sep">
          {TUNINGS.map((t) => (
            <button key={t.name} type="button" role="radio" aria-checked={t === tuning} onClick={() => onTuning(t)} className="hover-fill flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body leading-tight font-medium">{t.name}</span>
                <span className="num mt-0.5 block truncate text-footnote tracking-wide text-label2">{t.strings.map((s) => s.slice(0, -1)).join(' ')}</span>
              </span>
              <span className="grid size-6 shrink-0 place-items-center text-tint-text">{t === tuning && <Check size={20} weight="bold" aria-hidden />}</span>
            </button>
          ))}
        </div>
        {!desk && (
          <>
            <div className="mt-5 flex items-center gap-1 px-1 text-footnote font-semibold text-label2">
              Reference pitch
              <InfoTip text="Match an orchestra or a recording tuned off 440. Most music uses 440." />
            </div>
            {ref}
          </>
        )}
        {unitsRow}
        <div className="mt-2 flex min-h-13 items-center gap-3 rounded-card bg-cell px-4 py-2">
          <span className="flex-1 text-body">Headstock</span>
          <Seg label="Headstock" tone="neutral" className="max-w-52 min-w-0 flex-1" options={[...HEADSTOCKS]} value={headstock} onChange={chooseHeadstock} />
        </div>
      </div>
    </Overlay>
  );
}

type Action = { kind: 'hear'; r: Reading; tuning: Tuning; refCents: number } | { kind: 'pin'; string: number | null } | { kind: 'restart' };
const reduce = (s: TunerState, a: Action): TunerState => (a.kind === 'hear' ? step(s, a.r, a.tuning, a.refCents) : a.kind === 'pin' ? pinString(s, a.string) : startTuner(s.pinned));

/** What the screen draws of the tuner, but for the reading, which the needle and the number take from the dial. */
const sameView = (a: TunerState, b: TunerState) => a.now === b.now && (a.cents === null) === (b.cents === null) && a.steady === b.steady && (a.inBandSince === null) === (b.inBandSince === null) && a.crowded === b.crowded && a.pinned === b.pinned && a.marks === b.marks;

/** The level steps ~20 times a second; subscribed here so only the meter redraws for it. */
function InputLevel({ dim }: { dim: boolean }) {
  const level = useInputLevel();
  return <LiveMeter level={dim ? null : level} bars={14} height={24} barWidth={5} unlit="color-mix(in oklab, var(--label3-graphic) 65%, transparent)" />;
}

/** Desktop settings strip under the stage: the same three settings, and the input level. */
const SettingStrip = memo(function SettingStrip({ tuning, refHz, capo, dim, onOpen }: { tuning: Tuning; refHz: number; capo: string; dim: boolean; onOpen: () => void }) {
  const cell = (label: string, value: string, hint?: string) => {
    const inner = (
      <>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-footnote text-label2">{label}</span>
          <span className="num text-callout font-semibold">{value}</span>
        </span>
        {hint && <CaretUpDown size={16} className="text-label3" aria-hidden />}
      </>
    );
    return hint ? (
      <KeyHint label={hint} keys={label === 'Tuning' ? ['K'] : undefined} className="flex-1">
        <button type="button" onClick={onOpen} className={`hover-fill flex h-16 w-full items-center gap-3 px-5 text-left focus-visible:-outline-offset-2! ${label === 'Tuning' ? 'rounded-l-card' : ''}`}>
          {inner}
        </button>
      </KeyHint>
    ) : (
      <div className="flex h-16 flex-1 items-center gap-3 px-5">{inner}</div>
    );
  };
  return (
    <div className="mt-4 flex items-stretch divide-x divide-sep rounded-card bg-cell">
      {cell('Tuning', tuning.name, 'Change tuning')}
      {cell('Reference', `A4 = ${refHz} Hz`, 'Reference pitch')}
      {cell('Capo', capo)}
      <div className={`flex items-center px-5 ${dim ? "opacity-60" : ""}`} role="img" aria-label="Input level">
        <InputLevel dim={dim} />
      </div>
    </div>
  );
});

const capoLabel = (fret: number) => (fret === 0 ? 'None' : `Fret ${fret}`);

/** The page subtitle: tuning name and its six letters. */
export function TunerSub() {
  const { tuning } = useTunerPrefs();
  return (
    <>
      {tuning.name} · {tuningLetters(tuning)}
    </>
  );
}

export function Tuner() {
  const desk = useDesktop();
  const state = useInputState();
  const capo = capoLabel(useCapo());
  const lease = useMicLease();
  const { tuning, refHz, units, headstock, note } = useTunerPrefs();
  const [menu, setMenu] = useState(false);
  const [openMenu] = useState(() => () => setMenu(true));
  // Every pitch frame steps the tuner (~90 a second), but the screen redraws only when what it shows changes.
  const [tuner, setTuner] = useState(startTuner);
  const inner = useRef(tuner);
  const dispatch = (a: Action) => {
    const next = reduce(inner.current, a);
    inner.current = next;
    dial.set(next.euro?.x ?? 0);
    setTuner((shown) => (sameView(shown, next) ? shown : next));
  };
  const live = state.status === 'live';
  useKeepAwake(live, tuner);
  const mode: Mode = tuner.pinned === null ? 'auto' : 'string';

  const listen = () => {
    void getPref('inputDeviceId').then(
      (id) => lease.start(id),
      // Without the saved choice the browser's default input still works.
      () => lease.start(),
    );
  };
  // The tuner listens from the moment it opens; the lease turns the mic off again when it closes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(listen, []);
  // A new tuning or reference measures every string afresh.
  useEffect(() => dispatch({ kind: 'restart' }), [tuning, refHz]);

  const refCents = refCentsOf(refHz);
  const record = usePitchRecord('tuner', live, { tuning: tuning.name, refHz });
  const tuned = tuner.marks.map((m) => Number(m.s === 'ok')).join('');
  useEffect(() => record.mark('strings', tuned), [record, tuned]);
  usePitchFrames(live, (r) => {
    record.hear(r);
    dispatch({ kind: 'hear', r, tuning, refCents });
  });

  const pinAt = (i: number) => dispatch({ kind: 'pin', string: tuner.pinned === i ? null : i });
  // Per string with nothing pinned starts on the string in hand, else the lowest one not yet in tune.
  const setMode = (m: Mode) => {
    if (m === mode) return;
    const first = tuner.marks.findIndex((x) => x.s !== 'ok');
    dispatch({ kind: 'pin', string: m === 'auto' ? null : (tuner.now ?? Math.max(0, first)) });
  };

  useShortcuts(
    {
      p: () => setMode(mode === 'auto' ? 'string' : 'auto'),
      k: () => setMenu(true),
      r: () => !live && listen(),
    },
    { enabled: desk && !menu },
  );

  const mic = !live;
  const now = tuner.now ?? tuner.pinned;
  const pegs: Peg[] = tuning.strings.map((name, i) => ({ name, tuned: tuner.marks[i]?.s === 'ok', now: !mic && i === now && !tuner.crowded, pinned: i === tuner.pinned }));
  const stage = mic ? <MicPanel state={state} desk={desk} retry={listen} /> : <Stage tuner={tuner} tuning={tuning} units={units} desk={desk} />;
  // Phone: each segment sizes to its word, so a wider fallback font can't push "Per string" out at 320.
  const seg = <Seg label="Tuning mode" options={[...MODES]} value={mode} onChange={setMode} fit={!desk} />;
  const saveNote = note && (
    <p role="alert" className="mt-3 text-footnote text-bad sideways:col-span-2">
      {note}
    </p>
  );
  // Opened from a drill's tuning check: the way back to it (a home-screen app has no browser Back).
  const back = cameFrom('practice') && (
    <Button kind={allTuned(tuner) ? 'primary' : 'neutral'} size={desk ? 'desk' : 'md'} className={desk ? '' : 'mt-4 w-full sideways:col-span-2'} onClick={() => backOr('practice', ROUTES.practice.path)}>
      <CaretLeft size={20} aria-hidden />
      Back to drill
    </Button>
  );
  const menuEl = <TuningMenu open={menu} onClose={() => setMenu(false)} tuning={tuning} refHz={refHz} units={units} headstock={headstock} onTuning={chooseTuning} onRef={chooseRef} desk={desk} />;

  if (desk)
    return (
      <div className="flex h-full min-h-0 flex-col px-(--pad-result-x) pt-5 pb-6">
        <PaneHeader
          title="Tuner"
          sub={<TunerSub />}
          actions={
            <>
              {back}
              <KeyHint label="Switch mode" keys={['P']} side="bottom">
                <div className="w-70">{seg}</div>
              </KeyHint>
            </>
          }
        />
        <div className="mt-4 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_var(--tuner-strings)] gap-4">
          {stage}
          <div className="flex min-h-0 items-center justify-center rounded-panel bg-cell px-4 py-4">
            <PegBoard pegs={pegs} layout={headstock} dim={mic} desk onPin={pinAt} />
          </div>
        </div>
        <SettingStrip tuning={tuning} refHz={refHz} capo={capo} dim={mic} onOpen={openMenu} />
        {saveNote}
        {menuEl}
      </div>
    );
  return (
    <div className="pb-6 short-phone:pb-4 sideways:grid sideways:grid-cols-2 sideways:items-start sideways:gap-x-4 sideways:pb-0">
      <div className="flex items-center gap-2 sideways:col-start-2">
        <div className="min-w-0 flex-1">{seg}</div>
        <TuningPill tuning={tuning} refHz={refHz} capo={capo} onOpen={openMenu} />
      </div>
      <div className="mt-3 sideways:col-start-1 sideways:row-span-2 sideways:row-start-1 sideways:mt-0">{stage}</div>
      <div className="mt-4 compact-phone:mt-3 sideways:col-start-2">
        <PegBoard pegs={pegs} layout={headstock} dim={mic} desk={false} onPin={pinAt} />
      </div>
      {back}
      <SettingPills tuning={tuning} refHz={refHz} capo={capo} onOpen={openMenu} />
      {saveNote}
      {menuEl}
    </div>
  );
}
