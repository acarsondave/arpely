import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ClickTone } from '../audio/click';
import { useMetronome } from '../audio/metronome';
import { getPref, setPref } from '../store/prefs';
import { startsClicking, withClick } from '../store/tempoPrefs';
import { Minus, Plus } from '../ui/icons';
import { MetronomeToggle } from '../ui/MetronomeToggle';
import { useDesktop } from '../ui/media';
import { SideCard } from './frame';
import { addRun, countOutcome, MAX_BPM, MIN_BPM, pickTempo, scoreRef, STEP, type TempoPick, type TempoRun } from './tempo';

const BEATS = 4;

export type DrillTempo = {
  bpm: number;
  auto: boolean;
  on: boolean;
  /** The drill's past runs are read, so `bpm` and `on` are the ones it will run with. */
  ready: boolean;
  toggle: () => void;
  nudge: (d: number) => void;
  /** Called on each beat heard, so a run is filed only when the click actually sounded through it. */
  sounded: () => void;
  /** A new take starts (Again, or a tempo step that starts the take over): nothing heard yet counts toward it. */
  restart: () => void;
  /** Files a finished run's count against the tempo it ran at, then re-picks the next run's tempo. */
  settle: (count: number | undefined) => void;
};

/** Storage failing is a boundary: say so where it can be seen, the drill itself carries on. */
const failed = (what: string) => (err: unknown) => console.error(`Metronome: couldn't ${what}`, err);

/** How long a drill waits on its past runs before it plays at the starting tempo anyway. */
const READ_TIMEOUT_MS = 3000;

/**
 * A drill's metronome setting: whether it's on and the tempo, both remembered per drill (`key`), the
 * tempo picked by the rules in tempo.ts until the player changes it. Starts on unless it was turned off
 * here before; `startOn` is for a drill whose setup, or whose nature, decides that instead, and `keepOn`
 * hands a switch made in the drill back to that setup.
 */
export function useDrillTempo(key: string, start: number, startOn?: boolean, keepOn?: (on: boolean) => void): DrillTempo {
  // Tagged with the drill they were read for, so a switch of drill can't file a run under the old key.
  const [stored, setStored] = useState<{ key: string; runs: TempoRun[] } | null>(null);
  const runs = stored?.key === key ? stored.runs : null;
  const [on, setOn] = useState(() => startOn ?? startsClicking(undefined, key));
  const [picked, setPicked] = useState<TempoPick>({ bpm: start, auto: false, why: 'first' });
  const heard = useRef(0);
  // The tempo changed part-way through the take: its score belongs to neither tempo, so only the step is filed.
  const mixed = useRef(false);
  // The past runs never answered: the drill plays on, but filing now would write over the history it couldn't read.
  const blind = useRef(false);

  useEffect(() => {
    let live = true;
    blind.current = false;
    // A read that never answers would hold the drill (Timing and Patterns wait on `ready`) with no click.
    const stall = setTimeout(() => {
      if (!live) return;
      live = false;
      blind.current = true;
      failed('read its settings in time')(new Error(`no answer in ${READ_TIMEOUT_MS} ms`));
      setStored({ key, runs: [] });
    }, READ_TIMEOUT_MS);
    Promise.all([getPref('tempo'), getPref('metronome')])
      .then(([tempo, metronome]) => {
        if (!live) return;
        clearTimeout(stall);
        const mine = tempo?.[key] ?? [];
        setStored({ key, runs: mine });
        setPicked(pickTempo(mine, start, Date.now()));
        // A drill whose setup has its own Click switch starts the way the setup left it.
        setOn(startOn ?? startsClicking(metronome, key));
      })
      .catch((err: unknown) => {
        if (!live) return;
        clearTimeout(stall);
        failed('read its settings')(err);
        // Unreadable history still leaves a drill to play: the starting tempo, as if it were the first run.
        setStored({ key, runs: [] });
      });
    return () => {
      live = false;
      clearTimeout(stall);
    };
  }, [key, start, startOn]);

  const toggle = () => {
    if (runs === null) return;
    const next = !on;
    setOn(next);
    if (startOn !== undefined) return keepOn?.(next);
    getPref('metronome')
      .then((all) => setPref('metronome', withClick(all, key, next)))
      .catch(failed('save on or off'));
  };
  const nudge = (d: number) => {
    // Before the past runs are read, the pick they bring would overwrite the step.
    if (runs === null) return;
    // A new tempo is a new run: clicks heard at the old one don't count toward it.
    if (heard.current > 0) mixed.current = true;
    heard.current = 0;
    setPicked((p) => ({ bpm: Math.min(MAX_BPM, Math.max(MIN_BPM, p.bpm + d)), auto: false, why: 'manual' }));
  };
  const settle = (count: number | undefined) => {
    const beats = heard.current;
    const changed = mixed.current;
    heard.current = 0;
    mixed.current = false;
    // Two bars of click is the least that says anything about the tempo; the player's step stays picked.
    if (beats < BEATS * 2 || runs === null) return;
    // A step mid-take is kept for next time with no outcome: the player's choice, not a result.
    const run = changed
      ? { bpm: picked.bpm, outcome: 'none' as const, manual: true, at: Date.now(), score: undefined }
      : { bpm: picked.bpm, outcome: countOutcome(count, scoreRef(runs, picked.bpm)), manual: picked.why === 'manual', at: Date.now(), score: count && count > 0 ? count : undefined };
    const next = addRun(runs, run);
    setStored({ key, runs: next });
    setPicked(pickTempo(next, start, Date.now()));
    if (blind.current) return;
    getPref('tempo')
      .then((all) => setPref('tempo', { ...all, [key]: next }))
      .catch(failed('save the run'));
  };
  const sounded = useCallback(() => void heard.current++, []);
  const restart = useCallback(() => {
    heard.current = 0;
    mixed.current = false;
  }, []);
  return { bpm: picked.bpm, auto: picked.auto, on, ready: runs !== null, toggle, nudge, sounded, restart, settle };
}

/** For a drill on its own clock: each click it hears counts toward filing the run, as MetronomeControl's do. */
export function useHeardClicks(at: number, tempo: DrillTempo) {
  const { sounded } = tempo;
  useEffect(() => {
    if (at >= 0) sounded();
  }, [at, sounded]);
}

const stepButton = (label: string, icon: ReactNode, disabled: boolean, onClick: () => void, hero = false) => (
  <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className={`press grid ${hero ? 'size-14' : 'size-11'} shrink-0 place-items-center rounded-full bg-cell2 text-label disabled:text-label3`}>
    {icon}
  </button>
);

type ViewProps = {
  bpm: number;
  auto: boolean;
  on: boolean;
  /** The click can sound: a drill that listens runs it on the mic's clock, so without the mic the toggle is disabled rather than silently on. */
  live: boolean;
  beat: number | null;
  onToggle: () => void;
  onStep: (d: number) => void;
  range?: { min: number; max: number; step: number };
  /** Always the bar, for a drill with no side column on desktop. */
  bar?: boolean;
  /** Clicks to a bar: 4 unless the drill's own clock counts another metre (a 6/8 pattern). */
  beats?: number;
  /** The side column holds nothing else: the card takes the column with the toggle and the tempo, at hero
   * size, centred in it together, rather than a short band adrift at the column's foot. */
  fill?: boolean;
};

/**
 * A metronome the player can reach mid-drill: a bar right above the actions on the phone, a side card on
 * desktop. The toggle starts and stops the click; − and + step the tempo; the dots show the beat as heard.
 * A tempo the rules picked carries a quiet "auto" until the player changes it.
 */
export function MetronomeView({ bpm, auto, on, live, beat, onToggle, onStep, range = { min: MIN_BPM, max: MAX_BPM, step: STEP }, bar, beats = BEATS, fill }: ViewProps) {
  const desk = useDesktop();
  // The number is played only while a click sounds: on and live but paused, it is still the tempo to come.
  const sounding = on && live && beat !== null;
  const [said, setSaid] = useState('');
  const step = (d: number) => {
    onStep(d);
    setSaid(`${Math.min(range.max, Math.max(range.min, bpm + d))} bpm`);
  };
  const toggleButton = <MetronomeToggle on={on && live} beat={beat} beats={beats} big={desk} disabled={!live} onClick={onToggle} />;
  const hero = desk && !bar && fill;
  const tempoRow = (big: boolean) => (
    <div className={`flex items-center ${hero ? 'justify-center gap-4' : big ? 'justify-between' : 'gap-1'}`} role="group" aria-label={`Tempo, ${bpm} bpm${auto ? ', set from your last runs' : ''}`}>
      {stepButton('Slower', <Minus size={hero ? 22 : big ? 20 : 18} weight="bold" aria-hidden />, bpm <= range.min, () => step(-range.step), hero)}
      <span className={`flex ${hero ? 'min-w-36' : 'min-w-18'} flex-col items-center leading-none`} aria-hidden>
        {/* Silent, it's the tempo the click will start at, not one being played: it rests a step back. */}
        <span className={`num font-bold ${hero ? 'text-display-m' : big ? 'text-title1' : 'text-title3'} ${sounding ? '' : 'text-label2'}`}>{bpm}</span>
        <span className={`mt-1 ${hero ? 'text-subhead' : 'text-caption'} font-semibold ${auto ? 'text-tint-text' : 'text-label2'}`}>{auto ? 'auto bpm' : 'bpm'}</span>
      </span>
      {stepButton('Faster', <Plus size={hero ? 22 : big ? 20 : 18} weight="bold" aria-hidden />, bpm >= range.max, () => step(range.step), hero)}
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
    </div>
  );
  if (desk && !bar) {
    return (
      <SideCard label="Metronome" className={`flex flex-col items-stretch ${fill ? 'flex-1 justify-center gap-6' : 'gap-4'}`}>
        {toggleButton}
        {tempoRow(true)}
      </SideCard>
    );
  }
  return (
    // On desktop the bar keeps its two halves together over the actions rather than at opposite edges.
    <section aria-label="Metronome" className={`flex items-center gap-2 pb-3 ${desk ? 'justify-start gap-6' : 'justify-between'}`}>
      {toggleButton}
      {tempoRow(false)}
    </section>
  );
}

/** MetronomeView with its own click, for a drill that has no clock of its own. Chord drills pass the `chord` tone. */
export function MetronomeControl({ tempo, running, live, alone, run, tone = 'chord', bar }: { tempo: DrillTempo; running: boolean; live: boolean; /** The drill doesn't listen, so the click needs no mic; told when the browser won't start it. */ alone?: (stuck: boolean) => void; run: number; tone?: ClickTone; bar?: boolean }) {
  const beat = useMetronome(tempo.on && tempo.ready && running && live, tempo.bpm, BEATS, run, tone, alone);
  const { sounded, restart } = tempo;
  // Again starts a new take: clicks from the one left part-way don't count toward it.
  useEffect(() => restart(), [run, restart]);
  useEffect(() => {
    if (beat !== null) sounded();
  }, [beat, sounded]);
  return <MetronomeView bpm={tempo.bpm} auto={tempo.auto} on={tempo.on} live={live} beat={beat} onToggle={tempo.toggle} onStep={tempo.nudge} bar={bar} />;
}
