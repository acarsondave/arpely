import type { ReactNode } from 'react';
import type { Run } from '../plan/run';
import type { SessionPlan } from '../plan/session';
import { useDesktop } from '../ui/media';
import { RecPill, useRec } from './film';
import { CloseButton, VoiceButton } from './frame';
import { GuitarTag } from '../app/GuitarTag';
import { isQuick, QuickTag, Rail } from './sessionFrame';

/** The coach's voice choice, held by the session so every screen shows the same one. */
export type Voice = { on: boolean; toggle: () => void };

/** What a coached session gives a drill: its rail while the drill runs, then the bar over its result. */
export type SessionBar = {
  /** `live` is 0-1 of the task in hand. */
  rail: (live: number) => ReactNode;
  top: ReactNode;
  /** Leaves from the result with the next task as the saved place; Esc does the same. */
  exit: () => void;
};

/**
 * The header between a coached session's drills and over their results: where you are (the rail; on desktop the
 * routine's name, unless `result` names the drill just played), the capo and tuning, the voice, the way out.
 */
export function CoachBar({ plan, run, voice, result, onExit }: { plan: SessionPlan; run: Run; voice: Voice; /** The finished drill's title. */ result?: string; onExit: () => void }) {
  const desk = useDesktop();
  const rec = useRec();
  const named = desk && result === undefined;
  // Filming on an upright phone, the pill leaves the rail too little room, so it takes a line of its own, as in a live drill.
  const under = !desk && !!rec;
  const railAt = desk ? 'min-w-0 flex-1 mr-4' : under ? 'order-last w-full sideways:order-none sideways:mr-2 sideways:w-auto sideways:min-w-0 sideways:flex-1' : 'min-w-0 flex-1 mr-2';
  const ends = result !== undefined && run.at + 1 >= plan.tasks.length;
  return (
    <header className={`flex shrink-0 items-center ${desk ? 'h-19 gap-3 pt-2' : under ? 'flex-wrap gap-2 sideways:flex-nowrap' : 'gap-2'}`}>
      {named ? <h1 className="mr-4 min-w-0 flex-1 truncate text-title2 font-bold tracking-tight">{plan.routineName}</h1> : result !== undefined && <h1 className="sr-only">{result}</h1>}
      {!named && <Rail plan={plan} run={run} live={result === undefined ? 0 : 1} className={railAt} />}
      {named && isQuick(plan) && <QuickTag />}
      {rec && <RecPill rec={rec} />}
      {under && <span className="flex-1 sideways:hidden" />}
      <GuitarTag capoOnly={!desk} className={under ? 'slim-phone:hidden' : ''} />
      <VoiceButton on={voice.on} onToggle={voice.toggle} />
      <CloseButton label={ends ? 'Finish' : 'Exit. Your place is saved.'} onClick={onExit} />
    </header>
  );
}
