import { useState, type ReactNode } from 'react';
import { useInputLevel } from '../audio/browser';
import NumberFlow from '@number-flow/react';
import { Check, Hourglass, SpeakerSlash, Trophy, X } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { LiveMeter, SrLive } from '../ui/feedback';
import { useDesktop, motionTiming } from '../ui/media';
import { DrillGlyph, type Fx } from './DrillGlyph';
import { DeskDrill, SideCard } from './frame';
import { StageRow } from './StageRow';
import { TwoTone } from '../ui/Reps';

/**
 * Verdict beside the target. Heard: a check disc pops. Wrong: the chip of what was heard, struck
 * through, shakes once. `beside` a one-letter target, a long name is smaller on a slim phone, to leave the count its room. The target never turns red or shakes (docs/DESIGN.md feedback grammar).
 */
export function Verdict({ fx, beat, big = false, beside = false, heardAs }: { fx: Fx; beat: number; big?: boolean; beside?: boolean; heardAs?: string }) {
  if (fx === 'heard') {
    return (
      <span key={`v${beat}`} aria-hidden className={`fx-pop grid place-items-center rounded-full bg-ok text-canvas ${big ? 'size-14' : 'size-10'}`}>
        <Check size={big ? 30 : 22} weight="bold" />
      </span>
    );
  }
  if (fx === 'wrong' && heardAs) {
    return (
      <span key={`v${beat}`} aria-hidden className={`fx-shake inline-flex items-center rounded-full bg-cell2 font-bold text-label2 card-edge ${big ? 'h-14 gap-2 pr-5 pl-3.5 text-title1' : `h-10 gap-1.5 pr-3.5 pl-2.5 text-title3 ${beside && heardAs.length > 2 ? 'slim-phone:gap-1 slim-phone:pr-2.5 slim-phone:pl-2 slim-phone:text-footnote' : ''}`}`}>
        <X size={big ? 22 : 17} weight="bold" className="text-bad" />
        <s className="decoration-[0.09em]">{heardAs}</s>
      </span>
    );
  }
  return null;
}

/**
 * Neutral while listening, green on heard, neutral and still on a miss, so it never contradicts the verdict.
 * `big` is the desktop side card's meter: 22 tall bars spread across the card.
 */
export function DrillMeter({ fx, live = true, big = false }: { fx: Fx; live?: boolean; big?: boolean }) {
  // Subscribed here, not in the drill: the input level steps ~20 times a second and only the meter needs it.
  const heard = useInputLevel();
  const level = live ? heard : null;
  return <LiveMeter level={fx === 'wrong' ? 0.7 : (level ?? (fx === 'listening' ? (big ? 0.6 : 0.55) : 0.7))} tone={fx === 'heard' ? 'ok' : 'neutral'} bars={big ? 22 : 26} height={big ? 56 : 24} barWidth={9} gap={4} spread />;
}

/** The counted number, rolling digit by digit as it ticks (DESIGN.md §6 count tick). The count never moves off the target's row. */
export function Count({ value, className = '' }: { value: number; className?: string }) {
  // NumberFlow takes its timing as JS; it turns itself off under reduced motion.
  const [timing] = useState(() => motionTiming('--dur-enter'));
  return (
    <NumberFlow
      value={value}
      aria-hidden
      className={`num leading-[0.9] font-bold tracking-tight ${className}`}
      transformTiming={timing}
      spinTiming={timing}
      style={{ fontSize: 'var(--count-drill)', ['--number-flow-mask-height' as string]: '0.1em' }}
    />
  );
}

/** Fill is this run, the tick is the last run, the trophy caps the track at the best. A new best moves the trophy to the fill's end. */
export function BestTrack({ value, partial = 0, last, best, big = false, newBest = false, unit = '' }: { value: number; /** Of `value`, the reps to draw in the lighter wash, after the solid ones. */ partial?: number; last?: number; best?: number; big?: boolean; newBest?: boolean; unit?: string }) {
  if (best === undefined) return null;
  const cap = Math.max(best, value, 1);
  const tick = newBest ? best : last;
  const text = big ? 'text-callout' : 'text-footnote';
  return (
    <div className="w-full" aria-hidden>
      <div className="flex items-center gap-2">
        <div className="relative h-2 flex-1 rounded-full bg-cell2">
          {partial > 0 ? (
            <div className="absolute inset-y-0 left-0" style={{ width: `${(value / cap) * 100}%` }}>
              <TwoTone clean={value - partial} partial={partial} className="h-full" />
            </div>
          ) : (
            <div className="absolute inset-y-0 left-0 rounded-full bg-tint" style={{ width: `${Math.min(value / cap, 1) * 100}%`, transition: 'width var(--dur-base) var(--ease-out)' }} />
          )}
          {tick !== undefined && <span className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-label2" style={{ left: `${(tick / cap) * 100}%` }} />}
          {tick !== undefined && (
            <span className={`num absolute top-3.5 -translate-x-1/2 text-label2 ${text}`} style={{ left: `${(tick / cap) * 100}%` }}>
              {tick}
              {unit}
            </span>
          )}
        </div>
        <span className={`num flex shrink-0 items-center gap-1 font-semibold ${text}`}>
          <Trophy size={big ? 18 : 15} weight="fill" className={`text-tint ${newBest ? 'fx-lift' : ''}`} />
          {cap}
          {unit}
        </span>
      </div>
      <div className="h-6 tiny-phone:h-5" />
    </div>
  );
}

/**
 * In place of a count on a run the mic can't hear: the clock runs and nothing is counted. Not a live
 * region: every drill that shows it already says why in its own announcement.
 */
export function Uncounted() {
  return (
    <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-cell2 px-3 text-subhead font-semibold text-label2">
      <Hourglass size={16} weight="bold" aria-hidden />
      Not counted
    </span>
  );
}

/** Strum timing and Strum patterns score a take as percent in time. */
export const TIMING_UNIT = '%';

/** The click is off, or the mic can't hear it: one line and the one button that fixes it. */
export function ClickFix({ clickOn, onTurnOn, onRetry }: { clickOn: boolean; onTurnOn: () => void; onRetry: () => void }) {
  const desk = useDesktop();
  return (
    <div role="alert" className={`flex gap-3 rounded-card bg-bad/10 shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--bad)_45%,transparent)] ${desk ? 'items-center py-2 pr-2 pl-4' : 'flex-wrap items-center p-3 pl-4'}`}>
      <SpeakerSlash size={22} weight="bold" className="shrink-0 text-bad" aria-hidden />
      <p className="flex min-w-0 flex-1 items-center text-callout font-semibold">
        {!clickOn ? 'Click is off' : 'Mic can’t hear the click'}
        {clickOn && (
          <span className="ml-1 inline-block align-middle">
            <InfoTip text="Turn the phone volume up or move it closer to the guitar, so the mic hears the click and the strum together." />
          </span>
        )}
      </p>
      <button type="button" onClick={!clickOn ? onTurnOn : onRetry} className="press flex h-11 shrink-0 items-center rounded-full bg-tint px-5 text-body font-semibold text-on-tint hover-bright">
        {!clickOn ? 'Turn on' : 'Try again'}
      </button>
    </div>
  );
}

/** Mid-drill the fix hangs off what sits under it instead of joining the column, so
 * nothing moves when the mic stops hearing the click. `at` places the card; `cover` hides what it covers. */
export function FixSlot({ fix, at, cover, fill, className = '', children }: { fix: ReactNode; at: string; cover?: boolean; fill?: string; className?: string; children?: ReactNode }) {
  return (
    <div className={`relative ${fill ? 'flex min-h-0 flex-1 flex-col' : ''} ${className}`}>
      <div className={`${fill ? `flex min-h-0 flex-1 flex-col ${fill}` : ''} ${fix && cover ? 'invisible' : ''}`}>{children}</div>
      {fix && <div className={`absolute inset-x-0 z-10 ${at}`}>{fix}</div>}
    </div>
  );
}

type DrillBodyProps = {
  /** The glyph being asked for (a chord name, a note, a beat), and every one the drill can ask for, which sizes it. */
  target: string;
  ring?: readonly string[];
  label: string;
  fx: Fx;
  beat: number;
  heardAs?: string;
  /** False while the mic isn’t live: the meter idles instead of showing input. */
  live: boolean;
  count: number;
  /** This drill's previous run and its best, for the track under the count. */
  last?: number;
  best?: number;
  newBest?: boolean;
  /** The cue under (phone) or inside (desktop) the stage: the shape to play. */
  card?: ReactNode;
  /** Desktop: the session log column, when the drill keeps one. */
  log?: ReactNode;
  /** Desktop: the card of what comes next. */
  next?: ReactNode;
  /** Desktop: tempo and other instruments under the count. */
  instruments?: ReactNode;
  /** The mic isn't live: the clock runs, nothing is counted, and no meter pretends to hear. */
  uncounted?: boolean;
  /** Phone: a line said in the meter's place, for a screen with no room to give it a row of its own. */
  say?: ReactNode;
  sr: string;
};

/**
 * The live frame every counted drill fills in: target left with its verdict beside it, the count right
 * with the best track under it, then the meter and the cue. Desktop: log | stage | count, next, meter.
 */
export function DrillBody({ target, ring = [target], label, fx, beat, heardAs, live, count, last, best, newBest, card, log, next, instruments, uncounted = false, say, sr }: DrillBodyProps) {
  const desk = useDesktop();
  const read = (
    <div className="flex w-full flex-col items-end gap-3 tiny-phone:gap-1">
      {uncounted ? (
        <Uncounted />
      ) : (
        <>
          <Count value={count} />
          <BestTrack value={count} last={last} best={best} big={desk} newBest={newBest} />
        </>
      )}
    </div>
  );
  // Keyed by the beat, so a repeat of the same verdict pulses again.
  const glyph = (
    <DrillGlyph key={`g${beat}`} target={target} label={label} fx={fx} ring={desk ? ring : undefined}>
      <Verdict fx={fx} beat={beat} beside={target.length === 1} heardAs={heardAs} />
    </DrillGlyph>
  );
  if (desk) {
    return (
      <>
        <SrLive>{sr}</SrLive>
        <DeskDrill
          label={label}
          fx={fx}
          log={log}
          stage={
            <StageRow names={ring} card={card}>
              {glyph}
              <div className="mt-4 flex h-16 items-center justify-center">
                <Verdict fx={fx} beat={beat} big heardAs={heardAs} />
              </div>
            </StageRow>
          }
          side={
            <>
              <SideCard className={`flex flex-col justify-center ${next ? '' : 'flex-1'}`}>{read}</SideCard>
              {next}
              {instruments}
              {!uncounted && (
                <SideCard label="Input level">
                  <DrillMeter fx={fx} live={live} big />
                </SideCard>
              )}
            </>
          }
        />
      </>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-evenly gap-3 py-2 tiny-phone:gap-2 tiny-phone:py-1 sideways:grid sideways:grid-cols-2 sideways:content-center sideways:items-center sideways:gap-x-6">
      <SrLive>{sr}</SrLive>
      <div>
        <div className="flex items-end justify-between gap-3">
          {glyph}
          {/* A fixed width, so the best track doesn't collapse to its content. A miss chip beside a one-letter name may squeeze it; the count stays put. */}
          <div className={`pb-1 ${uncounted ? '' : 'w-33'}`}>{read}</div>
        </div>
        <div className="mt-4 h-6 tiny-phone:mt-2">{say ?? (!uncounted && <DrillMeter fx={fx} live={live} />)}</div>
      </div>
      {card}
    </div>
  );
}
