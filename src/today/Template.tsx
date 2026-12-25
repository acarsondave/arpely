import { useEffect, useMemo, useRef, useState } from 'react';
import { CaretRight, ListPlus } from '../ui/icons';
import { chordsBy, moduleForChords, moduleOf, MODULES, starterPlan } from '../plan/curriculum';
import { knownChordsOf, library, type LibraryState } from '../store/library';
import { newId, type Routine } from '../store/model';
import { useInputState } from '../audio/browser';
import { micAllowed } from '../app/mic';
import { Button } from '../ui/Button';
import { ErrLine } from '../ui/ErrLine';
import { InfoTip } from '../ui/InfoTip';
import { KeyHint } from '../ui/Kbd';
import { useDesktop } from '../ui/media';
import { Field, Overlay, Stepper } from '../ui/parts';
import { PlanPreview } from '../ui/PlanPreview';
import { useAct } from './rows';

/**
 * Where a template starts: the module onboarding placed them at, else the furthest one whose chords
 * they (or this routine) already play, the same rule onboarding suggests with.
 */
export const templateModule = (s: LibraryState, routine: Routine | null) => s.onboarding?.module ?? moduleForChords([...knownChordsOf(s), ...(routine?.chords ?? [])]);

/** The row's summary, as the sheet's total reads: drill minutes, then the song if the module has one. */
const summary = (n: number) => {
  const plan = starterPlan(n, () => '');
  const min = Math.round(plan.reduce((a, t) => (t.drill === 'song' ? a : a + t.seconds), 0) / 60);
  return `Module ${n} · ${min} min${plan.some((t) => t.drill === 'song') ? ' + song' : ''}`;
};
/** The most rows any module's plan has: the sheet keeps room for them so the stepper never moves under a thumb. */
const MOST_ROWS = Math.max(...MODULES.map((m) => starterPlan(m.n, () => '').length));

/** The picked module's chords are one span whose text changes, so the stepper's live region hears each step; every
 *  module's chords sit hidden in the same cell, so the stepper keeps one width and its minus holds still. */
const chordsLabel = (n: number) => (
  <span className="grid">
    <span className="col-start-1 row-start-1">{moduleOf(n).chords.join(' ')}</span>
    {MODULES.map((m) => (
      <span key={m.n} aria-hidden className="invisible col-start-1 row-start-1">
        {moduleOf(m.n).chords.join(' ')}
      </span>
    ))}
  </span>
);

/** No routine yet: a template is another way to make one, so it sits under New routine and over Import. */
export function TemplateButton({ desk, onOpen }: { desk: boolean; onOpen: () => void }) {
  return desk ? (
    <KeyHint label="Use a template" keys={['T']} side="bottom" className="mt-2.5 w-full max-w-xs">
      <Button kind="tonal" size="sm" className="w-full" onClick={onOpen}>
        <ListPlus size={18} weight="bold" aria-hidden />
        Use a template
      </Button>
    </KeyHint>
  ) : (
    <Button kind="tonal" className="mt-3 w-full max-w-xs" onClick={onOpen}>
      <ListPlus size={18} weight="bold" aria-hidden />
      Use a template
    </Button>
  );
}

/** The second way into an empty routine, under "Add your first task": what the template holds, at a glance. */
export function TemplateRow({ n, desk, onOpen }: { n: number; desk: boolean; onOpen: () => void }) {
  const button = (
    <button type="button" onClick={onOpen} className={`press flex min-h-16 w-full items-center gap-3 rounded-card pr-3 pl-4 text-left ${desk ? 'ghost-ring hover-fill' : 'bg-cell card-edge'}`}>
      <span className="grid size-8.5 shrink-0 place-items-center rounded-[--spacing(2.5)] bg-cell2 text-tint-text">
        <ListPlus size={18} weight="bold" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-tint-text">Use a template</span>
        <span className="num block truncate text-subhead text-label2">
          {summary(n)}
        </span>
      </span>
      <CaretRight size={16} weight="bold" className="shrink-0 text-label3-graphic" aria-hidden />
    </button>
  );
  return desk ? (
    <KeyHint label="Use a template" keys={['T']} side="bottom" className="w-full shrink-0">
      {button}
    </KeyHint>
  ) : (
    button
  );
}

/**
 * A starter set of drills for a module, previewed before it lands. With a routine it fills that
 * (empty) routine; without one it creates a routine, named for its module as onboarding does.
 */
export function TemplateSheet({ open, onClose, s, routine, from }: { open: boolean; onClose: () => void; s: LibraryState; routine: Routine | null; /** Open on this module, not theirs. */ from?: number }) {
  const desk = useDesktop();
  const [busy, setBusy] = useState(false);
  // Held from the moment of the tap: the routine this creates or fills must not relabel the sheet on its way out.
  const [{ target, start }, aim] = useState({ target: routine, start: from });
  if (open && !busy && (target !== routine || start !== from)) aim({ target: routine, start: from });
  const suggested = start ?? templateModule(s, target);
  const [pick, setPick] = useState<number | null>(null);
  const n = pick ?? suggested;
  // Made once per module, so stepping back and forth shows the same rows.
  const plan = useMemo(() => starterPlan(n), [n]);
  const { error, act, clear } = useAct();
  const mic = micAllowed(useInputState());
  const close = () => {
    setPick(null);
    clear();
    onClose();
  };
  // A save that lands after the sheet was closed (Esc, a drag) must not close whatever opened next, this sheet
  // opened again included: each opening counts, and a save only closes the opening it was made in.
  // A late save still closes a reopened sheet aimed at the same target (a routine, or none): it is full now and can't be filled.
  const openings = useRef(0);
  const isOpen = useRef(false);
  const aimedAt = useRef(target?.id);
  useEffect(() => void (aimedAt.current = target?.id), [target]);
  useEffect(() => {
    if (open && !isOpen.current) openings.current++;
    isOpen.current = open;
  }, [open]);
  // Unmounted while open (the window crossed the desk breakpoint): a late save must not close the next flow.
  useEffect(() => () => void (isOpen.current = false), []);
  const apply = () => {
    if (busy) return;
    setBusy(true);
    // Fresh ids on every save: done marks key on task ids, so two routines filled from one module must not share them.
    const tasks = plan.map((t) => ({ ...t, id: newId() }));
    const opening = openings.current, filling = target?.id;
    const change = target ? library.fillFromTemplate(target.id, tasks, chordsBy(n)) : library.createRoutine({ name: `Module ${n}`, chords: chordsBy(n), tasks });
    void act(change, target ? 'The template' : 'The routine').then((ok) => {
      setBusy(false);
      if (ok && isOpen.current && (openings.current === opening || aimedAt.current === filling)) close();
    });
  };
  return (
    <Overlay
      open={open}
      onClose={close}
      title={start ? 'Module preview' : 'Use a template'}
      size="sm"
      footer={
        <Button className="w-full" disabled={busy} onClick={apply}>
          {target ? `Add ${plan.length} tasks` : start ? 'Create and switch' : 'Create routine'}
        </Button>
      }
    >
      {/* The desk dialog leaves its body to the content; the phone sheet pads it already. */}
      <div className={`flex flex-col gap-5 ${desk ? 'px-6 pt-1 pb-6' : ''}`}>
        <Field label="Level" tip={<InfoTip text="Each module adds its chords to the ones before it." />}>
          {/* Beside the stepper, a title under ~200px wrapped 3 or 4 lines by module. Below 22rem of card the stepper
              moves up to the eyebrow row and the title takes the card's full width. */}
          <div className="@container">
            <div className="card-edge grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-card bg-cell py-2 pr-2 pl-4">
              <div className="num col-start-1 row-start-1 text-footnote font-semibold text-tint-text">Module {n}</div>
              {/* Every title shares one cell, only the picked one seen: stepping never changes the card's height. */}
              <div className="col-span-2 col-start-1 row-start-2 grid self-start text-callout font-semibold text-balance @min-[22rem]:col-span-1">
                {MODULES.map((m) => (
                  <span key={m.n} aria-hidden={m.n !== n || undefined} className={`col-start-1 row-start-1 self-start ${m.n === n ? '' : 'invisible'}`}>
                    {m.title}
                  </span>
                ))}
              </div>
              <span className="col-start-2 row-start-1 @min-[22rem]:row-span-2">
                <Stepper value={n} label="module" format={chordsLabel} onChange={setPick} min={1} max={MODULES.length} />
              </span>
            </div>
          </div>
        </Field>
        <div>
          <PlanPreview plan={plan} mic={mic} desk={desk} />
          <div aria-hidden style={{ height: `calc(var(--spacing) * ${(desk ? 13 : 12) * (MOST_ROWS - plan.length)})` }} />
        </div>
        {error && <ErrLine>{error}</ErrLine>}
      </div>
    </Overlay>
  );
}
