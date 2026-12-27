import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowsDownUp, ArrowUp, Check, HandTap, Lock, Metronome, Microphone, Plus } from '../ui/icons';
import type { Task } from '../store/model';
import { Chord, hasChord } from '../ui/Chord';
import { InfoTip } from '../ui/InfoTip';
import { Seg } from '../ui/Seg';
import { useDesktop } from '../ui/media';
import { Wheel } from '../drills/Wheel';
import { RungLadder } from './Finder';
import { INTERVALS, LOW_FROM, picked, playable, semisOf, type EarConfig, type IntervalId, type Way } from '../drills/earQuiz';
import { CIRCLE } from '../drills/circleQuiz';
import { RUNGS, type Ladder } from '../drills/finderQuiz';
import { fitted, useRow } from './chordRow';
import { PreviewGlyph } from './frame';
import { RingChain } from './RingChain';
import { Setup } from './setup';
import { positionDots, ScaleNeck } from '../drills/scaleNeck';
import { KEYS, POSITIONS, SCALES, type ScaleConfig } from '../drills/scales';
import type { SpiderConfig } from '../drills/spider';
import { SpiderSetup } from './spiderSetup';
import { BpmStepper } from './bpmStepper';
import { StrumRow } from '../drills/strumRow';
import { PATTERN_BPM, TIMED_BPM, TIMING_BPM } from './tempoKeys';
import { PickTilt } from './PickTilt';
import { GrooveRail } from './GrooveRail';
import { TwoNotes } from './Ear';
import { patternOf } from '../audio/pattern';
import { useSavedPatterns } from '../app/strumPatterns';

/**
 * Each drill's setup: what the
 * drill works on, picked before it starts. A setup never runs in front of a routine task or a coached
 * session; it opens from Any drill and from a task's Edit chords.
 */

/** What a setup hands back: the task to run, and for the interval ear the answer mode and set. */
export type SetupDone = { task: Task; ear?: EarConfig; scales?: ScaleConfig; spider?: SpiderConfig };

/** compact: a pool with a long name (Fmaj7) in a 4-column grid, smaller type so the name fits its cell. */
const chip = (on: boolean, compact = false) =>
  `press flex h-12 items-center justify-center gap-1.5 rounded-full font-bold ${compact ? 'min-w-0 px-2 text-callout' : 'min-w-14 px-4 text-title3'} ${on ? 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_2px_var(--tint)]' : 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)]'}`;

/** The pool under the diagrams: a grid when it fills a row, else centred on the diagrams' own axis, wrapping if the form is narrow. */
const POOL = { shapes: { few: 4, many: 8, grid: 'grid-cols-4', wide: 'sm:grid-cols-8' }, pair: { few: 3, many: 6, grid: 'grid-cols-3', wide: 'sm:grid-cols-6' } };
const poolRow = (count: number, kind: keyof typeof POOL) => {
  const { few, many, grid, wide } = POOL[kind];
  if (count < few) return 'flex flex-wrap justify-center gap-2 [&>*]:min-w-18';
  return `grid gap-2 ${grid} ${count < many ? 'sm:flex sm:flex-wrap sm:justify-center sm:[&>*]:min-w-18' : wide}`;
};

/** A chord in the pool. The chord already standing as From can't also be To, so it shows greyed. */
function PoolChip({ name, on, from, compact, onClick }: { name: string; on: boolean; from?: boolean; compact?: boolean; onClick: () => void }) {
  if (from) {
    return (
      <span className={`flex h-12 items-center justify-center rounded-full bg-cell2 font-bold text-label3 ${compact ? 'min-w-0 px-2 text-callout' : 'min-w-14 px-4 text-title3'}`} role="img" aria-label={`${name}, already the From chord`}>
        {name}
      </span>
    );
  }
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={chip(on, compact)}>
      {/* A compact grid has no room for the check, so no chip in it gets one: the tint ring alone marks the pick. */}
      {on && !compact && <Check size={16} weight="bold" aria-hidden />}
      {name}
    </button>
  );
}

/** Desktop preview: the first chord at stage size beside its shape, the next one small and dim. */
function ChordPreview({ name, next }: { name?: string; next?: string }) {
  if (!name) {
    return (
      <div className="grid aspect-[4/5] w-(--preview-chord) place-items-center rounded-panel border-2 border-dashed border-sep" aria-hidden>
        <Plus size={32} className="text-label3" />
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-(--gap-setup) gap-y-4">
      <PreviewGlyph label={`First chord ${name}`}>{name}</PreviewGlyph>
      <div className="w-(--preview-chord) min-w-0">
        <Chord name={name} fit />
      </div>
      {next && (
        <div className="flex flex-col items-center gap-1">
          <Chord name={next} width={88} dim fingers={false} />
          <span className="text-body font-semibold text-label2">{next}</span>
        </div>
      )}
    </div>
  );
}

const err = (text: string) => (
  <p role="alert" className="text-callout font-semibold text-bad">
    {text}
  </p>
);

/** `save`: opened from a task's Edit chords, so Start becomes Save. `failed`: why the last Save didn't land. */
type Props = { task: Task; pool: string[]; ear: EarConfig; scales: ScaleConfig; spider: SpiderConfig; ladder: Ladder; save?: boolean; failed?: string; onStart: (done: SetupDone) => void; onClose: () => void };

/** The setup for a task's drill. A drill with nothing to pick (picking, songs, a timer) has none. */
export function DrillSetup(p: Props) {
  switch (p.task.drill) {
    case 'changes':
      return <ChangesSetup {...p} />;
    case 'trainer':
    case 'reinforce':
      return <TrainerSetup {...p} />;
    case 'rotation':
      return <RotationSetup {...p} />;
    case 'timing':
    case 'picking':
    case 'pattern':
      return <TempoSetup {...p} />;
    case 'circle':
      return <CircleSetup {...p} />;
    case 'finder':
      return <FinderSetup {...p} />;
    case 'ear':
      return <EarSetup {...p} />;
    case 'scales':
      return <ScalesSetup {...p} />;
    case 'spider':
      return <SpiderSetup task={p.task} spider={p.spider} onStart={p.onStart} onClose={p.onClose} />;
    default:
      return null;
  }
}

/** Whether a drill has a setup to show. */
export const hasSetup = (drill: Task['drill']) => ['changes', 'trainer', 'reinforce', 'rotation', 'timing', 'picking', 'pattern', 'circle', 'finder', 'ear', 'scales', 'spider'].includes(drill);

const usable = (pool: string[]) => pool.filter(hasChord);

/** One Minute Changes: two tiles, the active one takes the chip tapped. Both the same is refused inline. */
function ChangesSetup({ task, pool, save, failed, onStart, onClose }: Props) {
  const desk = useDesktop();
  const chords = usable(pool);
  const [pair, setPair] = useState<[string, string]>(() => {
    const [a, b] = task.chords ?? [];
    return a && b ? [a, b] : [chords[0] ?? 'C', chords[1] ?? 'G'];
  });
  const [side, setSide] = useState<0 | 1>(1);
  const same = pair[0] === pair[1];
  const pick = (c: string) => setPair((p) => (side === 0 ? [c, p[1]] : [p[0], c]));
  const tile = (i: 0 | 1, label: string) => {
    const name = pair[i];
    const active = side === i;
    return (
      <button
        type="button"
        aria-label={`${label}: ${name}`}
        aria-pressed={active}
        onClick={() => setSide(i)}
        className={`press flex flex-1 flex-col items-center gap-2 rounded-panel bg-cell py-5 ${same ? 'shadow-[inset_0_0_0_2px_var(--bad)]' : active ? 'shadow-[inset_0_0_0_2.5px_var(--tint)]' : 'shadow-[inset_0_0_0_1px_var(--sep)]'}`}
      >
        <span className={`leading-none font-bold ${name.length > 2 ? 'text-large' : 'text-(length:--glyph-note)'}`}>{name}</span>
        <Chord name={name} width={desk ? 132 : 96} fingers={false} />
      </button>
    );
  };
  const other = pair[side === 0 ? 1 : 0];
  return (
    <Setup
      title="Chord changes"
      save={save}
      disabled={same}
      error={same ? err('Pick two different chords') : failed && err(failed)}
      seconds={task.seconds}
      onClose={onClose}
      onStart={() => onStart({ task: { ...task, chords: [...pair] } })}
      preview={<ChordPreview name={pair[0]} next={pair[1]} />}
      form={
        <>
          <div className="flex items-center gap-3">
            {tile(0, 'From')}
            <span className="text-title1 text-label3" aria-hidden>
              ⇄
            </span>
            {tile(1, 'To')}
          </div>
          <div className={poolRow(chords.length, 'pair')} role="group" aria-label={`Chord for ${side === 0 ? 'From' : 'To'} (the other is ${other})`}>
            {chords.map((c) => (
              <PoolChip key={c} name={c} on={c === pair[side]} from={c === other && !same} compact={chords.some((n) => n.length > 3)} onClick={() => pick(c)} />
            ))}
          </div>
        </>
      }
    />
  );
}

/** Toggles a chord in an ordered pick: tapping adds it at the end, tapping again takes it out. */
const toggle = (list: string[], c: string) => (list.includes(c) ? list.filter((x) => x !== c) : [...list, c]);

/** Chord trainer: the shapes for the block, called in the order picked. None picked is refused inline. */
function TrainerSetup({ task, pool, save, failed, onStart, onClose }: Props) {
  const desk = useDesktop();
  const chords = usable(pool);
  const [sel, setSel] = useState<string[]>(() => (task.chords?.filter(hasChord).length ? task.chords.filter(hasChord) : chords.slice(0, 3)));
  const empty = sel.length === 0;
  // The row holds as many diagrams as its real width fits; the rest show as +N rather than wrapping or clipping.
  const row = useRef<HTMLDivElement>(null);
  const { width } = useRow(row);
  const shown = fitted(sel.length, width, desk ? 120 : 84, desk ? 32 : 16, desk ? 4 : 3);
  const compact = chords.some((c) => c.length > 3);
  return (
    <Setup
      title={task.drill === 'reinforce' ? 'Chord reinforcement' : 'Chord trainer'}
      save={save}
      disabled={empty}
      error={empty ? err('Pick at least one shape') : failed && err(failed)}
      seconds={task.seconds}
      onClose={onClose}
      onStart={() => onStart({ task: { ...task, chords: sel } })}
      preview={<ChordPreview name={sel[0]} next={sel[1]} />}
      form={
        <>
          <div ref={row} className={`flex min-h-37 items-end justify-center ${desk ? 'gap-8' : 'gap-4'}`}>
            <span className="sr-only">Called in this order{sel.length > shown ? `, ${sel.length - shown} more not shown` : ''}</span>
            {empty ? (
              <div className="flex h-37 w-full items-center justify-center rounded-panel border-2 border-dashed border-sep" aria-hidden>
                <Plus size={28} className="text-label3" />
              </div>
            ) : (
              <>
                {sel.slice(0, shown).map((c) => (
                  <div key={c} className="flex flex-col items-center gap-1">
                    <Chord name={c} width={desk ? 120 : 84} fingers={false} />
                    <span className="text-title3 font-bold">{c}</span>
                  </div>
                ))}
                {sel.length > shown && (
                  <span className="num mb-8 grid h-12 min-w-12 shrink-0 place-items-center rounded-full bg-cell2 px-3 text-title3 font-bold text-label2" aria-hidden>
                    +{sel.length - shown}
                  </span>
                )}
              </>
            )}
          </div>
          <div className={poolRow(chords.length, 'shapes')} role="group" aria-label="Shapes">
            {chords.map((c) => (
              <PoolChip key={c} name={c} on={sel.includes(c)} compact={compact} onClick={() => setSel((s) => toggle(s, c))} />
            ))}
          </div>
        </>
      }
    />
  );
}

/** Chord rotation: the ring, in the order tapped; each chip carries its place. Two at least. */
function RotationSetup({ task, pool, save, failed, onStart, onClose }: Props) {
  const chords = usable(pool);
  const [ring, setRing] = useState<string[]>(() => (task.chords && task.chords.length >= 2 ? task.chords.filter(hasChord) : chords.slice(0, 3)));
  const short = ring.length < 2;
  return (
    <Setup
      title="Chord rotation"
      save={save}
      disabled={short}
      error={short ? err('Pick at least two chords') : failed && err(failed)}
      seconds={task.seconds}
      onClose={onClose}
      onStart={() => onStart({ task: { ...task, chords: ring } })}
      preview={<ChordPreview name={ring[0]} next={ring[1]} />}
      form={
        <>
          <RingChain ring={ring} />
          <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Chords in the ring, in order">
            {chords.map((c) => {
              const n = ring.indexOf(c);
              return (
                <button key={c} type="button" aria-pressed={n >= 0} onClick={() => setRing((r) => toggle(r, c))} className={chip(n >= 0)}>
                  {n >= 0 && <span className="num grid size-6 place-items-center rounded-full bg-tint text-footnote text-on-tint">{n + 1}</span>}
                  {c}
                </button>
              );
            })}
          </div>
        </>
      }
    />
  );
}

/** Strum timing and patterns: the tempo, as the stepper's big number. */
function TempoSetup({ task, onStart, onClose }: Props) {
  const desk = useDesktop();
  const [bpm, setBpm] = useState(task.tempo ?? (task.drill === 'pattern' ? PATTERN_BPM : task.drill === 'picking' ? TIMED_BPM : TIMING_BPM));
  const tempo = <BpmStepper bpm={bpm} onChange={setBpm} />;
  const saved = useSavedPatterns();
  const pattern = task.drill === 'pattern' ? patternOf(task, saved) : null;
  const picks = task.drill === 'picking';
  // The stepper over what the drill
  // plays, and on desktop a still of the drill: one strum per click over its empty groove rail, or the
  // pattern at stage size.
  const form = (
    <>
      {tempo}
      {pattern ? (
        <div className={`rounded-card bg-cell ${desk ? 'px-5 py-3.5' : 'px-3.5 py-3'}`}>
          {/* The row's own label already starts with the name. */}
          <p className="mb-1.5 truncate text-callout font-semibold" aria-hidden>
            {pattern.name}
          </p>
          <StrumRow pattern={pattern} now={-1} small />
        </div>
      ) : (
        <>
          <ClickPulse picks={picks} />
          {picks && !desk && <PickTilt now={null} />}
        </>
      )}
    </>
  );
  const preview = pattern ? (
    <>
      <h2 className="text-large font-bold">{pattern.name}</h2>
      <div className="w-full max-w-(--setup-pattern-w)">
        <StrumRow pattern={pattern} now={-1} big />
      </div>
    </>
  ) : (
    <>
      <span className="grid size-40 place-items-center rounded-full bg-tint text-on-tint" role="img" aria-label={picks ? 'One pick on every click, down then up' : 'One down strum on every click'}>
        {picks ? <ArrowsDownUp size={84} weight="bold" aria-hidden /> : <ArrowDown size={84} weight="bold" aria-hidden />}
      </span>
      <div className="flex w-full max-w-(--setup-preview-w) flex-col gap-4">
        {picks && <PickTilt now={null} big />}
        <GrooveRail hits={[]} big picks={picks} />
      </div>
    </>
  );
  return (
    <Setup
      title={pattern ? 'Strum pattern' : picks ? 'Alternate picking' : 'Strum timing'}
      seconds={task.seconds}
      onClose={onClose}
      onStart={() => onStart({ task: { ...task, tempo: bpm } })}
      preview={preview}
      form={form}
    />
  );
}

/** The clicks as a row of strokes, one per click: down strums for Strum timing, down and up for picking. */
function ClickPulse({ picks }: { picks: boolean }) {
  return (
    // The phone has no preview, so the row carries what the desktop still says.
    <div className="flex items-center justify-center gap-2.5" role="img" aria-label={picks ? 'One pick on every click, down then up' : 'One down strum on every click'}>
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className="grid aspect-square w-9 min-w-0 place-items-center rounded-full bg-cell text-label3-graphic shadow-[inset_0_0_0_1px_var(--sep)]">
          {picks && i % 2 === 1 ? <ArrowUp size={16} weight="bold" aria-hidden /> : <ArrowDown size={16} weight="bold" aria-hidden />}
        </span>
      ))}
    </div>
  );
}

/** Note circle: nothing to pick, so the setup shows the circle it asks about. */
function CircleSetup({ task, onStart, onClose }: Props) {
  const desk = useDesktop();
  return (
    <Setup
      title="Note circle"
      seconds={task.seconds}
      onClose={onClose}
      onStart={() => onStart({ task })}
      preview={
        <>
          <h2 className="text-setup-note leading-none font-bold">
            After F
          </h2>
          <div className="grid w-full max-w-(--setup-form-w) grid-cols-7 gap-1.5" aria-hidden>
            {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => (
              <span key={n} className="grid h-16 place-items-center rounded-xl bg-canvas text-title2 font-bold shadow-[inset_0_0_0_1px_var(--sep)]">
                {n}
              </span>
            ))}
          </div>
        </>
      }
      form={
        <div className="flex justify-center">
          {/* 288 fits a 320 phone's content width; 300 overflowed it. */}
          <Wheel size={desk ? 380 : 288} label={`The ${CIRCLE.length} notes in a circle`} />
        </div>
      }
    />
  );
}

/** Note finder: the ladder, where the last run left it. The rung is earned, so it isn't picked here. */
function FinderSetup({ task, ladder, onStart, onClose }: Props) {
  const rung = RUNGS[ladder.at] ?? RUNGS[0];
  return (
    <Setup
      title="Note finder"
      seconds={task.seconds}
      onClose={onClose}
      onStart={() => onStart({ task })}
      preview={<PreviewGlyph label={rung?.label ?? 'Note finder'}>{ladder.at + 1}</PreviewGlyph>}
      form={<RungLadder at={ladder.at} pips={ladder.pips} />}
    />
  );
}

const WAYS: readonly { way: Way; label: string; Icon: typeof ArrowUp }[] = [
  { way: 'up', label: 'Up', Icon: ArrowUp },
  { way: 'down', label: 'Down', Icon: ArrowDown },
  { way: 'together', label: 'Together', Icon: ArrowsDownUp },
];

/**
 * Interval ear: name it or sing it, which intervals, which ways. Singing locks the octave and
 * "together" (playable() leaves them out), and the lock shows it rather than a sentence.
 */
function EarSetup({ task, ear, onStart, onClose }: Props) {
  const [cfg, setCfg] = useState<EarConfig>(ear);
  const sing = cfg.answer === 'sing';
  const live = playable(cfg);
  const left = picked(cfg);
  // The preview's still question: the first interval in play, sounding up from the lowest root.
  // playable() never comes back empty; the fallback is for the type checker.
  const still: IntervalId = live.intervals[0] ?? 'P5';
  const flip = <T extends string>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  // Direction chips are callout-sized and keep their arrow when locked.
  // Below the narrow breakpoint they tighten so Up, Down and Together hold one line on a 320 phone.
  const lockChip = (key: string, on: boolean, off: boolean, label: ReactNode, aria: string, onClick: () => void, icon?: ReactNode) => (
    <button key={key} type="button" aria-pressed={!off && on} aria-label={aria} disabled={off} onClick={onClick} className={icon ? `press flex h-12 items-center gap-1.5 rounded-full px-3 text-callout font-semibold narrow:gap-2 narrow:px-4 ${off ? 'bg-cell2 text-label3' : on ? 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_2px_var(--tint)]' : 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)]'}` : off ? 'flex h-12 items-center gap-2 rounded-full bg-cell2 px-4 text-title3 font-bold text-label3' : chip(on)}>
      {icon ?? (off ? <Lock size={16} weight="bold" aria-hidden /> : on && <Check size={16} weight="bold" aria-hidden />)}
      {label}
    </button>
  );
  return (
    <Setup
      title="Interval ear"
      disabled={!left.intervals.length || !left.ways.length}
      error={!left.intervals.length ? err('Pick at least one interval') : !left.ways.length ? err('Pick at least one direction') : undefined}
      seconds={task.seconds}
      onClose={onClose}
      onStart={() => onStart({ task, ear: cfg })}
      preview={
        <>
          <div className="w-full max-w-(--setup-preview-w)">
            <TwoNotes q={{ id: still, way: 'up', low: LOW_FROM, semis: semisOf(still) }} sounding={0} shown={false} sing={sing} you={null} big />
          </div>
          {!sing && left.intervals.length > 0 && (
            <div className="grid w-full max-w-(--setup-preview-w) grid-cols-3 gap-2" aria-hidden>
              {/* The answers as picked, so clearing a chip clears its cell. */}
              {left.intervals.map((id) => (
                <span key={id} className="grid h-16 place-items-center rounded-xl bg-canvas text-title2 font-bold shadow-[inset_0_0_0_1px_var(--sep)]">
                  {id}
                </span>
              ))}
            </div>
          )}
        </>
      }
      form={
        <>
          <Seg<EarConfig['answer']>
            label="Answer by"
            big
            value={cfg.answer}
            onChange={(answer) => setCfg((c) => ({ ...c, answer }))}
            options={[
              {
                value: 'name',
                label: (
                  <span className="flex items-center gap-2">
                    <HandTap size={20} weight="bold" aria-hidden />
                    Name it
                  </span>
                ),
              },
              {
                value: 'sing',
                label: (
                  <span className="flex items-center gap-2">
                    <Microphone size={20} weight="fill" aria-hidden />
                    Sing it
                  </span>
                ),
              },
            ]}
          />
          <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Intervals">
            {INTERVALS.map(({ id, name }) =>
              lockChip(id, cfg.intervals.includes(id), sing && id === 'P8', id, name, () => setCfg((c) => ({ ...c, intervals: flip<IntervalId>(c.intervals, id) }))),
            )}
            {sing && <InfoTip text="An octave is the same note sung higher, so it's left out when you sing." />}
          </div>
          {/* 281 of a 320 phone's 288px; from 360 up, 321 of 328. */}
          <div className="flex flex-wrap justify-center gap-1.5 narrow:gap-2" role="group" aria-label="Direction">
            {WAYS.map(({ way, label, Icon }) =>
              lockChip(way, cfg.ways.includes(way), sing && way === 'together', label, label, () => setCfg((c) => ({ ...c, ways: flip<Way>(c.ways, way) })), <Icon size={16} weight="bold" className="narrow:size-4.5" aria-hidden />),
            )}
          </div>
        </>
      }
    />
  );
}

/** Scales: which scale, key and position, up and/or down (one always stays on), and the click. */
function ScalesSetup({ task, scales, onStart, onClose }: Props) {
  const desk = useDesktop();
  const [cfg, setCfg] = useState<ScaleConfig>(scales);
  const neck = <ScaleNeck cfg={cfg} dots={positionDots(cfg)} />;
  const pill = (on: boolean) => `press flex h-12 items-center gap-2 rounded-full px-4 text-callout font-semibold ${on ? 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_2px_var(--tint)]' : 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)]'}`;
  // Turning off the last direction is refused: the pressed one just stays on.
  const keyArrows = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = KEYS.indexOf(cfg.key), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (at + step + KEYS.length) % KEYS.length;
    setCfg((c) => ({ ...c, key: KEYS[next] ?? c.key }));
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };
  const way = (k: 'up' | 'down') => setCfg((c) => (c[k] && !c[k === 'up' ? 'down' : 'up'] ? c : { ...c, [k]: !c[k] }));
  return (
    <Setup
      title="Scales"
      seconds={task.seconds}
      onClose={onClose}
      onStart={() => onStart({ task, scales: cfg })}
      preview={
        <div className="w-full max-w-(--setup-preview-w)">{neck}</div>
      }
      form={
        // The phone has no preview stage, so the neck heads the form.
        <div className={desk ? 'contents' : 'flex flex-col gap-5'}>
          {!desk && neck}
          <Seg<ScaleConfig['scale']> label="Scale" className={desk ? undefined : /* ! beats Seg's own h-11 whatever the CSS order */ 'h-12!'} value={cfg.scale} onChange={(scale) => setCfg((c) => ({ ...c, scale }))} options={SCALES.map((x) => ({ value: x.id, label: x.label }))} />
          {/* A radio group like Scale and Position beside it: one tab stop, the arrows move the key. */}
          <div className="flex flex-wrap justify-center gap-2" role="radiogroup" aria-label="Key" onKeyDown={keyArrows}>
            {KEYS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={cfg.key === k} tabIndex={cfg.key === k ? 0 : -1} onClick={() => setCfg((c) => ({ ...c, key: k }))} className={`press grid size-12 place-items-center rounded-full text-title3 font-bold ${cfg.key === k ? 'bg-tint/15 text-tint-text shadow-[inset_0_0_0_2px_var(--tint)]' : 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--sep)]'}`}>
                {k}
              </button>
            ))}
          </div>
          <Seg label="Position" tone="neutral" value={String(cfg.position)} onChange={(v) => setCfg((c) => ({ ...c, position: Number(v) }))} options={POSITIONS.map((n) => ({ value: String(n), label: String(n) }))} />
          <div className="flex flex-wrap justify-center gap-2">
            <div className="flex gap-2" role="group" aria-label="Direction">
              <button type="button" aria-pressed={cfg.up} aria-disabled={cfg.up && !cfg.down} onClick={() => way('up')} className={pill(cfg.up)}>
                <ArrowUp size={18} weight="bold" aria-hidden />
                Up
              </button>
              <button type="button" aria-pressed={cfg.down} aria-disabled={cfg.down && !cfg.up} onClick={() => way('down')} className={pill(cfg.down)}>
                <ArrowDown size={18} weight="bold" aria-hidden />
                Down
              </button>
            </div>
            <button type="button" aria-pressed={cfg.click} onClick={() => setCfg((c) => ({ ...c, click: !c.click }))} className={pill(cfg.click)}>
              <Metronome size={18} weight="bold" aria-hidden />
              Click
            </button>
          </div>
        </div>
      }
    />
  );
}
