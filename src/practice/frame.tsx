import { type ReactNode } from 'react';
import { useCapo } from '../app/utilities';
import { ArrowRight, Check, SpeakerHigh, SpeakerSlash, Stop, X } from '../ui/icons';
import { SrLive } from '../ui/feedback';
import { KeyHint } from '../ui/Kbd';
import { useDesktop } from '../ui/media';
import { useSidewaysPhone } from '../ui/orientation';
import { SAFE_X } from '../ui/safeArea';
import { ChordCue } from './ChordCue';
import { RecPill, useRec } from './film';
import { Chord } from '../ui/Chord';
import { isSpiderWalk, SpiderCue } from '../ui/SpiderCue';
import type { Task } from '../store/model';

/* The frame every practice surface shares (docs/DESIGN.md §10): a top bar, the work in the middle, the
   ways out at the bottom. Phone is one column; desktop adds the side column and docks the actions. */

/** "1 minute", "2 minutes", for text a screen reader speaks. */
export const counted = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

type ActKind = 'primary' | 'neutral' | 'end' | 'quiet';

/**
 * The practice screens' own button, not ui/Button: the practice row is 56px with
 * body type on a phone and title3 on desktop, and End is a red-tinted label on a red wash, not plain red.
 */
const ACT_LOOK: Record<ActKind, string> = {
  primary: 'bg-tint text-on-tint shadow-md shadow-tint/25 hover-bright',
  neutral: 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--outline-ring)] hover-lift',
  end: 'bg-end-wash text-end-label shadow-[inset_0_0_0_1.5px_var(--end-edge)]',
  quiet: 'bg-transparent text-label2 hover-fill',
};

/** An action in the bottom row. On desktop its shortcut shows in a tooltip, never as text on the button. */
export function Act({ icon, label, keys, kind = 'neutral', grow = 1, onClick, hint, disabled }: {
  icon?: ReactNode;
  label: ReactNode;
  keys?: string;
  kind?: ActKind;
  grow?: number;
  onClick?: () => void;
  /** The accessible name when the visible label isn't enough (a countdown, a consequence). */
  hint?: string;
  disabled?: boolean;
}) {
  const desk = useDesktop();
  const button = (
    <button
      type="button"
      aria-label={hint}
      // aria-disabled, not disabled, keeps focus mid-drill; the shortcut layer reads it to spend a disabled action's key.
      aria-disabled={disabled || undefined} aria-keyshortcuts={keys === 'Esc' ? 'Escape' : keys}
      onClick={disabled ? undefined : onClick}
      className={`press flex h-14 w-full min-w-0 items-center justify-center gap-2.5 rounded-full px-4 font-semibold max-narrow:gap-1 max-narrow:px-3 max-narrow:[&>svg]:size-4.5 whitespace-nowrap aria-disabled:cursor-default aria-disabled:opacity-40 [&>svg]:shrink-0 ${desk ? 'text-title3' : 'text-body'} ${ACT_LOOK[kind]}`}
    >
      {icon}
      {label}
    </button>
  );
  const tip = hint ?? (typeof label === 'string' ? label : undefined);
  return (
    <div className="flex min-w-0 max-narrow:min-w-fit" style={{ flex: `${grow} 1 0` }}>
      {desk && keys ? (
        <KeyHint label={tip} keys={[keys]} side={kind === 'end' ? 'top-end' : 'top'} className="min-w-0 flex-1 [&>button]:w-full">
          {button}
        </KeyHint>
      ) : (
        button
      )}
    </div>
  );
}

/** The row of actions at the bottom of a screen. */
export function Actions({ children, bounded = false }: { children: ReactNode; bounded?: boolean }) {
  const desk = useDesktop();
  // On desktop a bounded row belongs to the result panel above it (mt-auto there): mb-auto pairs with it
  // so panel and actions sit together in the middle of the pane, not at its foot. On a phone it closes the
  // page with no gap of its own.
  const bound = bounded ? `mx-auto max-w-(--result-w) ${desk ? 'mb-auto' : ''}` : '';
  // Three pills with icons don't fit a 320px phone; the words stay, the icons go.
  return <div className={`flex w-full shrink-0 max-narrow:has-[>:nth-child(3)]:[&_button>svg]:hidden ${desk ? 'gap-3 pt-5' : bounded ? 'gap-2.5' : 'gap-2.5 pt-3'} ${bound}`}>{children}</div>;
}

// A 1px separator ring; off is a sunken fill held by a heavier label3 ring.
// No hover fill: the 6% fill is for rows and ghost buttons (DESIGN.md), and on a solid disc it reads as a hole.
const iconButton = 'press grid size-11 shrink-0 place-items-center rounded-full';
const iconOn = 'bg-cell text-label shadow-[inset_0_0_0_1px_var(--outline-ring)]';
const iconOff = 'bg-cell2 text-label2 shadow-[inset_0_0_0_1.5px_var(--label3-graphic)]';

/** The coach's voice, on or off. There are no recorded lines yet, so this only keeps the choice for when there are. */
export function VoiceButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const desk = useDesktop();
  const label = on ? 'Coach voice on' : 'Coach voice off';
  const button = (
    <button type="button" aria-label={label} aria-pressed={on} onClick={onToggle} className={`${iconButton} ${on ? iconOn : iconOff}`}>
      {on ? <SpeakerHigh size={20} weight="fill" aria-hidden /> : <SpeakerSlash size={20} weight="bold" aria-hidden />}
    </button>
  );
  return desk ? (
    <KeyHint label={label} side="bottom">
      {button}
    </KeyHint>
  ) : (
    button
  );
}

export function CloseButton({ label = 'Close', onClick }: { label?: string; onClick: () => void }) {
  const desk = useDesktop();
  const button = (
    <button type="button" aria-label={label} onClick={onClick} className={`${iconButton} ${iconOn}`}>
      <X size={20} weight="bold" aria-hidden />
    </button>
  );
  return desk ? (
    <KeyHint label={label} keys={['Esc']} side="left">
      {button}
    </KeyHint>
  ) : (
    button
  );
}

/** The capo the drill listens with. One set and since taken off the neck makes every right note wrong, so it is named wherever notes are judged. */
export function CapoTag({ line, className = '' }: { /** A small line under the title, where a pill would squeeze it. */ line?: boolean; className?: string }) {
  const capo = useCapo();
  if (capo === 0) return null;
  return (
    <span className={`text-footnote text-label2 ${line ? 'block' : 'flex h-8 shrink-0 items-center rounded-full bg-cell2 px-2.5 font-semibold'} ${className}`} role="img" aria-label={`Capo on fret ${capo}`}>
      Capo {capo}
    </span>
  );
}

/**
 * The top of every practice screen. Phone: close or End on the left, the title centred or leading.
 * Desktop: the title leads, the clock and extras sit right and End moves to the action row (Esc).
 */
export function Top({ rail, ...bar }: TopBar & { /** A coached session's rail. */ rail?: ReactNode }) {
  const desk = useDesktop();
  // Its own line under the bar. A sideways phone is too short for one, so there it sits under the title.
  const tucked = useSidewaysPhone();
  return (
    <>
      <Bar {...bar} under={tucked && rail} />
      {rail && !tucked && <div className={desk ? 'mt-1' : 'mt-3'}>{rail}</div>}
    </>
  );
}

type TopBar = {
  title?: ReactNode;
  clock?: string;
  clockLabel?: string;
  extra?: ReactNode;
  /** The drill judges notes or chords, so a capo that's set is named. */
  capo?: boolean;
  /** Phone only; a live drill ends from here, a screen with no session just closes. */
  end?: { label: string; onClick: () => void };
};

function Bar({ title, clock, clockLabel, extra, capo, end, under }: TopBar & { under?: ReactNode }) {
  const desk = useDesktop();
  const sideways = useSidewaysPhone();
  const rec = useRec();
  if (desk) {
    return (
      <header className="flex h-19 shrink-0 items-center gap-6 pt-2">
        <h1 className="min-w-0 flex-1 truncate text-title2 font-bold tracking-tight">{title}</h1>
        {rec && <RecPill rec={rec} />}
        {capo && <CapoTag />}
        {extra}
        {clock && (
          <span className="num text-display-m leading-none font-bold tracking-tight" role="timer" aria-label={clockLabel}>
            {clock}
          </span>
        )}
      </header>
    );
  }
  // Nothing on the right while recording: three columns keep the REC pill on the timer's centre line.
  const centred = rec && end && !clock && !extra;
  return (
    <div className={centred ? 'grid grid-cols-[1fr_auto_1fr] items-center gap-3' : 'flex items-center gap-3'}>
      {end ? (
        <button type="button" onClick={end.onClick} className="press flex h-12 shrink-0 items-center justify-center justify-self-start gap-1.5 rounded-full bg-end-wash px-4 text-body font-semibold text-end-label max-narrow:w-12 max-narrow:px-0">
          {/* Alone under 360px, an X would read as the sheet's close button; a stop square says "end the run". */}
          <X size={18} weight="bold" aria-hidden className="max-narrow:hidden" />
          <Stop size={20} weight="fill" aria-hidden className="hidden max-narrow:block" />
          <span className="max-narrow:sr-only">{end.label}</span>
        </button>
      ) : null}
      {/* Rolling: the pill takes the title's slot (the recording is the news). Else the title wraps, never "G Chord Perf…". */}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {rec ? (
          <div className="flex justify-center sideways:-my-1.5">
            <h1 className="sr-only">{title}</h1>
            <RecPill rec={rec} />
          </div>
        ) : (
          <h1 className="line-clamp-2 text-body leading-tight font-bold break-words">{title}</h1>
        )}
        {/* Beside the clock a pill would break a one-word title in two, so upright it's a line of the title. */}
        {capo && !rec && !sideways && <CapoTag line className="-mt-1" />}
        {under}
      </div>
      {capo && sideways && <CapoTag />}
      {extra}
      {clock && (
        <span className="num text-display-s leading-none font-bold tracking-tight" role="timer" aria-label={clockLabel}>
          {clock}
        </span>
      )}
    </div>
  );
}

/** A finished task run on its own: nothing is live to end, so the bar only closes. */
export function ResultTop({ title, actions, onClose }: { title: ReactNode; actions?: ReactNode; onClose: () => void }) {
  const desk = useDesktop();
  if (desk) {
    return (
      <header className="flex h-19 shrink-0 items-center gap-4 pt-2">
        <h1 className="min-w-0 flex-1 truncate text-title2 font-bold tracking-tight">{title}</h1>
        {actions}
        <CloseButton onClick={onClose} />
      </header>
    );
  }
  // The spacer balances the close button so the title sits on the page's centre line.
  return (
    <div className="flex items-center gap-3">
      <CloseButton onClick={onClose} />
      <h1 className="min-w-0 flex-1 truncate text-center text-body font-bold">{title}</h1>
      <span className="size-11 shrink-0" aria-hidden />
    </div>
  );
}

/** The page body: phone padding, or the desktop pane's, filling the shell; `sr` is what a screen reader hears on arrival. */
export function Page({ children, sr }: { children: ReactNode; sr?: string }) {
  const desk = useDesktop();
  return (
    <div className={`flex h-full min-w-0 flex-col overflow-hidden bg-canvas text-label ${desk ? 'px-8 pb-6' : `${SAFE_X} pt-[calc(env(safe-area-inset-top)+--spacing(3))] pb-[max(env(safe-area-inset-bottom),--spacing(4))]`}`}>
      {sr && <SrLive>{sr}</SrLive>}
      {children}
    </div>
  );
}

/** The raised surface the work sits on. With `fx` it carries the drill's verdict ring. */
export function Stage({ children, label, className = '', fx }: { children: ReactNode; label: string; className?: string; fx?: string }) {
  return (
    <section aria-label={label} data-fx={fx} className={`flex min-h-0 flex-col items-center justify-center gap-(--gap-stack) overflow-hidden rounded-panel bg-cell card-edge px-(--pad-stage-x) py-6 ${fx ? 'fx-card' : ''} ${className}`}>
      {children}
    </section>
  );
}

export type LogRow = { left: number; chord: string; unit?: string; ok: boolean };

/** The session log column: time left · what was heard · clean or miss, newest first on a lifted row. Open from the start with its first row waiting, so the first answer doesn't squeeze the stage. */
export function RunLog({ rows }: { rows: readonly LogRow[] }) {
  return (
    <aside aria-label="This session" className="flex min-h-0 flex-col overflow-hidden rounded-panel bg-cell card-edge">
      <ol className="min-h-0 flex-1 overflow-hidden px-2 py-2 [mask-image:linear-gradient(180deg,#000_78%,transparent_98%)]">
        {rows.length === 0 && <li aria-hidden className="flex h-11 items-center rounded-xl bg-cell2 px-3 text-subhead text-label3">–</li>}
        {rows.map((r, i) => (
          <li key={rows.length - i} className={`grid h-11 grid-cols-[--spacing(11)_1fr_auto] items-center gap-2 rounded-xl px-3 ${i === 0 ? 'bg-cell2' : ''}`}>
            <span className="num text-subhead text-label2">{mmss(r.left)}</span>
            <span className={`truncate text-title3 font-bold ${r.ok ? '' : 'text-label2 line-through decoration-[0.08em]'}`}>
              {r.chord}{r.unit && <>{' '}<span className="inline-block text-footnote font-medium text-label2">{r.unit}</span></>}
            </span>
            <span role="img" aria-label={r.ok ? 'clean' : 'miss'} className={`grid size-7 place-items-center rounded-full ${r.ok ? 'bg-ok/15 text-ok' : 'bg-bad/15 text-bad'}`}>
              {r.ok ? <Check size={16} weight="bold" /> : <X size={16} weight="bold" />}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}

/** The side column's "then" card: the chord after this one, dim, taking the column's free height. */
export function SideNext({ name }: { name: string }) {
  return (
    <section aria-label={`Next ${name}`} className="flex min-h-0 flex-1 items-center justify-center gap-5 rounded-panel bg-cell card-edge px-6 py-4">
      <ArrowRight size={24} weight="bold" className="shrink-0 text-label3-graphic" aria-hidden />
      <span className="text-large font-bold text-label2">{name}</span>
      <div className="min-w-0" style={{ width: 'clamp(96px, 8vw, 140px)' }}>
        <Chord name={name} fit dim fingers={false} />
      </div>
    </section>
  );
}

/** A plain instrument panel in the side column. */
export function SideCard({ children, label, className = '' }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <section aria-label={label} className={`rounded-panel bg-cell card-edge px-6 py-5 ${className}`}>
      {children}
    </section>
  );
}

/** The live drill on desktop: [session log] | stage | side column. Drills with a log pass it at every moment, so the columns hold still. */
export function DeskDrill({ label, stage, side, log, fx }: { label: string; stage: ReactNode; side?: ReactNode; log?: ReactNode; fx?: string }) {
  const cols = `${log ? 'var(--desk-log) ' : ''}minmax(0,1fr)${side ? ' var(--desk-side)' : ''}`;
  return (
    <div className="grid min-h-0 flex-1 gap-5 pt-4" style={{ gridTemplateColumns: cols }}>
      {log}
      <Stage label={label} fx={fx}>
        {stage}
      </Stage>
      {side && <div className="flex min-h-0 flex-col gap-4">{side}</div>}
    </div>
  );
}

/** The first target at stage size but still: no verdict, no live meter. */
export function PreviewGlyph({ children, label }: { children: ReactNode; label: string }) {
  return (
    <span role="img" aria-label={label} className="leading-none font-bold tracking-tight" style={{ fontSize: 'clamp(120px, min(11vw, 24vh), 260px)', lineHeight: 0.82 }}>
      {children}
    </span>
  );
}

/**
 * What the task is about, shown rather than described: a spider walk as its pictogram, chords as shapes,
 * and under either the player's own note, which is theirs and always shows.
 */
export function TaskCue({ task, big, width, wide }: { task: Task; big: boolean; /** Has the whole width: on a sideways phone the note goes beside the chords. */ wide?: boolean; /** Chord width when the caller scales it with the window. */ width?: number }) {
  const chords = task.chords?.length ? task.chords : null;
  return (
    <div className={`flex max-w-full flex-col items-center gap-4 text-center ${wide && (chords?.length ?? 0) < 5 ? 'sideways:flex-row sideways:gap-6 sideways:text-left' : 'flat-phone:gap-2'}`}>
      {isSpiderWalk(task) ? <SpiderCue big={big} /> : chords && <ChordCue names={chords} drill={task.drill} width={width ?? (big ? 150 : 104)} />}
      {task.note && <p className="max-w-md text-callout text-label2">{task.note}</p>}
    </div>
  );
}
