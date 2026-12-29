import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { coachLeft, stopCoach } from '../audio/coach';
import { ArrowCounterClockwise, Check, MicrophoneSlash, SkipForward } from '../ui/icons';
import { SrLive } from '../ui/feedback';
import { InfoTip } from '../ui/InfoTip';
import { Plaque } from '../ui/Plaque';
import { useDesktop } from '../ui/media';
import { CountRing } from './countRing';
import { BestTrack } from './drill';
import { AUTO_NEXT, tick } from './autoNext';
import { useRec } from './film';
import { Act, Actions } from './frame';
import { SignalBars } from './signalBars';
import { RepLegend, TwoTone } from '../ui/Reps';

export { AUTO_NEXT };

/** Runs `settle` each time the drill ends. Keyed to the ending, not to the callback, whose identity changes every render of the session. */
export function useOnEnd(over: boolean, settle: () => void) {
  const fire = useEffectEvent(settle);
  useEffect(() => {
    if (over) fire();
  }, [over]);
}

/**
 * The coached countdown on a finished drill: AUTO_NEXT seconds while `active` (held while a take saves, and for a line
 * longer than what is left), then `onNext`. The second value puts it back for Again, which the coach makes way for.
 */
export function useAutoNext(on: boolean, onNext: () => void) {
  const active = !useRec()?.saving && on;
  const [left, setLeft] = useState(AUTO_NEXT);
  const next = useEffectEvent(onNext);
  const over = left <= 0;
  useEffect(() => {
    if (!active) return;
    if (over) {
      next();
      return;
    }
    const id = setInterval(() => {
      const said = coachLeft();
      setLeft((n) => tick(n, said));
    }, 1000);
    return () => clearInterval(id);
  }, [active, over]);
  const restart = () => {
    stopCoach(true);
    setLeft(AUTO_NEXT);
  };
  return [left, restart] as const;
}

type ResultKind = 'normal' | 'best' | 'first' | 'withheld' | 'zero';

/**
 * One result grammar for every counted drill. normal: the number with its track to the best. best: the
 * trophy pops at the fill's end. first: the number alone, nothing to compare, over its clean and partial split when graded. withheld: the number
 * greys, the track goes hollow and the reason stays inline. zero: the mic heard you and nothing counted.
 */
export function Result({ kind, value, unit, last, best, context, extra, zeroLine = 'None heard', reps, sr }: {
  kind: ResultKind;
  value: number | string;
  unit?: string;
  last?: number;
  best?: number;
  context?: ReactNode;
  extra?: ReactNode;
  zeroLine?: string;
  /** How the counted reps rang, for a drill that grades them. */
  reps?: { clean: number; partial: number };
  sr: string;
}) {
  const desk = useDesktop();
  const withheld = kind === 'withheld';
  const align = desk ? 'items-start' : 'items-center';
  const verdict = withheld ? (
    <div className={`flex w-full flex-col gap-3 ${align}`}>
      <div className="h-2 w-full rounded-full border-2 border-dashed border-label3-graphic" aria-hidden />
      <p role="status" className="flex items-center gap-2 text-callout font-semibold">
        <MicrophoneSlash size={20} weight="bold" className="text-bad" aria-hidden />
        Too quiet to count
        <SignalBars lit={2} />
        <InfoTip text="Runs the mic can't hear clearly aren't kept, so your best stays honest. Again keeps the better take." />
      </p>
    </div>
  ) : kind === 'zero' ? (
    <div className={`flex w-full flex-col gap-3 ${align}`}>
      <div className="h-2 w-full rounded-full bg-cell2" aria-hidden />
      <p className="text-callout font-semibold text-label2">{zeroLine}</p>
    </div>
  ) : kind === 'first' && !reps ? null : (
    <div className={`flex w-full flex-col ${kind === 'first' ? 'gap-3' : 'gap-1'} ${align}`}>
      {kind === 'first' && reps && <TwoTone {...reps} className="h-2 w-full" />}
      {kind !== 'first' && <BestTrack value={typeof value === 'number' ? value : 0} partial={reps?.partial} last={last} best={best} big={desk} newBest={kind === 'best'} />}
      {reps && <RepLegend {...reps} big={desk} />}
    </div>
  );
  const number = (
    <div className="flex shrink-0 items-end gap-3" aria-hidden>
      {kind === 'best' && <Plaque art="best" size={desk ? 72 : 56} className="fx-pop mb-2 sideways:mb-0 self-end" />}
      <span className={`num leading-[0.85] font-bold tracking-tight ${withheld ? 'text-label3' : ''} ${desk ? '' : 'text-(length:--glyph-song) sideways:text-display-m'}`} style={desk ? { fontSize: 'clamp(88px, min(7.4vw, 13vh), 148px)' } : undefined}>
        {value}
      </span>
      {unit && <span className={`num pb-1.5 sideways:pb-0 font-semibold ${desk ? 'text-title2' : 'text-title3'} ${unit === '%' ? '-ml-2' : ''} ${withheld ? 'text-label3' : 'text-label2'}`}>{unit}</span>}
    </div>
  );
  if (desk) {
    // One bounded panel: the number beside its track, grouped with the actions under it.
    return (
      <div className="mx-auto mt-auto flex w-full max-w-(--result-w) has-[>.has-scroller]:min-h-0 flex-col gap-5 pt-4">
        <SrLive>{sr}</SrLive>
        <div className="flex shrink-0 flex-col gap-5 rounded-panel bg-cell px-(--pad-result-x) py-(--pad-result-y)">
          {context && <div className="flex">{context}</div>}
          <div className={`flex items-center gap-x-(--gap-result) ${kind === 'first' && !reps ? 'justify-center' : ''}`}>
            {number}
            {verdict && <div className="min-w-0 flex-1 pt-6">{verdict}</div>}
          </div>
        </div>
        {extra}
      </div>
    );
  }
  return (
    <div className="mx-auto flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-4 sideways:gap-2">
      <SrLive>{sr}</SrLive>
      {context}
      {/* A sideways phone has no height to stack them: the number goes beside its track, as on desktop. */}
      <div className="contents sideways:flex sideways:w-full sideways:max-w-lg sideways:items-center sideways:justify-center sideways:gap-8">
        {number}
        {verdict}
      </div>
      {extra}
    </div>
  );
}

/** Why today's tick didn't save, between a result and its actions. It can end in the browser's own words, of any length, so it is cut (on the span: a clamp on the padded line shows the next one in its padding). */
export function SaveNote({ note }: { note?: string | null }) {
  return note ? <p role="alert" className="shrink-0 px-4 py-3 text-center text-footnote text-bad sideways:py-1.5 lg:pb-0"><span className="line-clamp-3 sideways:line-clamp-1">{note}</span></p> : null;
}

/** `retry`: the run wasn't kept, so Again leads on Enter and Done moves to D. */
type SoloProps = { coached?: false; onAgain: () => void; onDone: () => void; doneLabel?: string; retry?: boolean };
type CoachedProps = { coached: true; next: string; left?: number; of: number; onAgain: () => void; onNext: () => void; onSkip: () => void; skipHint?: string };

/**
 * End of a drill. Solo: Again and Done, Done primary. Coached: Again, the next step with its countdown, and Skip.
 */
export function ResultActions(p: SoloProps | CoachedProps) {
  const again = <ArrowCounterClockwise size={22} weight="bold" aria-hidden />;
  if (p.coached) {
    return (
      <Actions bounded>
        <Act icon={again} label="Again" keys="A" hint="Run this drill again and keep the better result" onClick={p.onAgain} />
        <Act
          kind="primary"
          grow={1.3}
          keys="Enter"
          hint={p.left === undefined ? p.next : `${p.next} now. Starts by itself in ${p.left} seconds.`}
          onClick={p.onNext}
          label={
            <span className="flex items-center gap-2.5">
              {p.next}
              {p.left !== undefined && <CountRing n={p.left} of={p.of} />}
            </span>
          }
        />
        <Act icon={<SkipForward size={22} weight="fill" aria-hidden />} label="Skip" keys="S" hint={p.skipHint ?? 'Move on without recording this drill'} onClick={p.onSkip} />
      </Actions>
    );
  }
  return (
    <Actions bounded>
      <Act kind={p.retry ? 'primary' : undefined} icon={again} label="Again" keys={p.retry ? 'Enter' : 'A'} onClick={p.onAgain} />
      <Act kind={p.retry ? undefined : 'primary'} icon={<Check size={22} weight="bold" aria-hidden />} label={p.doneLabel ?? 'Done'} keys={p.retry ? 'D' : 'Enter'} onClick={p.onDone} />
    </Actions>
  );
}
