import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowElbowDownLeft, ArrowRight, Plus } from '../ui/icons';
import { useShortcuts } from '../app/shortcuts';
import { library } from '../store/library';
import { newId, NOTE_MAX, QUICK_MINUTES, TASK_LIMIT, TITLE_MAX, type Routine } from '../store/model';
import { Button } from '../ui/Button';
import { InfoTip } from '../ui/InfoTip';
import { KeyHint } from '../ui/Kbd';

const MINUTES = [1, 2, 3, 5, 10];

const Steps = ({ at, desk }: { at: number; desk: boolean }) => (
  <span className="flex gap-1" role="img" aria-label={`Step ${at + 1} of 3`}>
    {[0, 1, 2].map((i) => (
      <span key={i} className={`rounded-full ${desk ? 'h-1.5 w-5' : 'h-1 w-4'} ${i <= at ? 'bg-tint' : 'bg-cell2'}`} />
    ))}
  </span>
);

/** The list's last row once a routine is full: the same place, with the count and the reason. */
export function AddLimit({ desk }: { desk: boolean }) {
  return (
    <li className={`flex items-center gap-3 pr-2 pl-4 text-label3 ${desk ? 'min-h-14' : 'min-h-13'}`}>
      <span className="grid size-8 place-items-center rounded-lg bg-cell2" aria-hidden>
        <Plus size={16} weight="bold" />
      </span>
      <span className="flex-1 font-semibold" aria-disabled>
        Add task
      </span>
      <span className="num text-subhead text-label2">
        {TASK_LIMIT}/{TASK_LIMIT}
      </span>
      <InfoTip text={`A routine holds up to ${TASK_LIMIT} tasks. Start another routine for more.`} />
    </li>
  );
}

/**
 * B6: add a task without leaving the list. Name, then an optional note, then minutes; Enter moves
 * on. The minutes start on the length picked last time. Drills, chords and
 * splitting stay in the full editor, one tap away under More.
 */
export function QuickAdd({
  routine,
  desk,
  lastMinutes,
  onClose,
  onMore,
  act,
}: {
  routine: Routine;
  desk: boolean;
  lastMinutes: number;
  onClose: () => void;
  /** The full editor (drill, chords, splitting), carrying over the name typed so far. */
  onMore: (title: string) => void;
  act: (p: Promise<unknown>) => Promise<boolean>;
}) {
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [minutes, setMinutes] = useState(MINUTES.includes(lastMinutes) ? lastMinutes : QUICK_MINUTES);
  const chips = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLLIElement>(null);
  // Each step grows the row; keep all of it above the phone tab bar (scroll-mb) instead of under it.
  useEffect(() => {
    row.current?.scrollIntoView({ block: 'nearest' });
  }, [step]);
  useShortcuts({ Escape: onClose }, { modal: true });

  const next = () => {
    if (step === 0 && !title.trim()) return;
    setStep((s) => s + 1);
  };
  const add = () => {
    const task = { id: newId(), title: title.trim(), drill: 'none' as const, seconds: minutes * 60, note: note.trim() };
    void act(library.addTasks(routine.id, [task]).then(() => library.rememberQuickMinutes(minutes))).then((ok) => ok && onClose());
  };
  // Minutes is one radio group: arrows move the choice, Enter adds.
  const onChips = (e: KeyboardEvent) => {
    const at = MINUTES.indexOf(minutes);
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (by) {
      e.preventDefault();
      const i = Math.min(MINUTES.length - 1, Math.max(0, at + by));
      setMinutes(MINUTES[i] ?? minutes);
      chips.current?.querySelectorAll<HTMLElement>('[role=radio]')[i]?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      add();
    }
  };

  const field =
    step < 2 ? (
      <input
        key={step}
        autoFocus
        className="field min-w-0 flex-1"
        aria-label={step === 0 ? 'Task name' : 'Note (optional)'}
        placeholder={step === 0 ? 'Task name' : 'What is it for? (optional)'}
        maxLength={step === 0 ? TITLE_MAX : NOTE_MAX}
        value={step === 0 ? title : note}
        onChange={(e) => (step === 0 ? setTitle : setNote)(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          next();
        }}
      />
    ) : (
      <div ref={chips} className="flex flex-1 items-center gap-2" role="radiogroup" aria-label="Minutes" onKeyDown={onChips}>
        {MINUTES.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={m === minutes}
            tabIndex={m === minutes ? 0 : -1}
            autoFocus={m === minutes}
            onClick={() => setMinutes(m)}
            className={`press num h-11 rounded-full text-callout font-semibold ${desk ? 'w-14' : 'min-w-11 flex-1'} ${m === minutes ? 'bg-tint text-on-tint' : 'hover-fill bg-cell2'}`}
          >
            {m}
          </button>
        ))}
        <span className="shrink-0 pl-0.5 text-subhead text-label2">min</span>
      </div>
    );
  const more = step === 0 && (
    <button type="button" onClick={() => onMore(title.trim())} className="press h-11 shrink-0 px-2 text-callout font-semibold text-tint-text">
      More
    </button>
  );
  const skip = step === 1 && (
    <button type="button" onClick={next} className="press h-11 shrink-0 px-2 text-callout font-semibold text-tint-text">
      Skip
    </button>
  );
  const nextButton = step < 2 && (
    <KeyHint label="Next" keys={['↵']}>
      <button type="button" aria-label="Next" disabled={step === 0 && !title.trim()} onClick={next} className="press grid size-11 shrink-0 place-items-center rounded-full bg-tint text-on-tint disabled:bg-cell2 disabled:text-label3">
        {desk ? <ArrowElbowDownLeft size={20} weight="bold" aria-hidden /> : <ArrowRight size={20} weight="bold" aria-hidden />}
      </button>
    </KeyHint>
  );
  const name = step > 0 && <span className="min-w-0 truncate text-subhead font-semibold">{title.trim()}</span>;

  if (desk) {
    return (
      <li ref={row} aria-label="New task" className="flex min-h-19 items-center gap-4 bg-tint/5 pr-3 pl-4 shadow-[inset_3px_0_0_var(--tint)]">
        <span className="flex w-38 shrink-0 flex-col gap-2">
          <Steps at={step} desk />
          {name}
        </span>
        {field}
        {more}
        {skip}
        {nextButton}
        {step === 2 && (
          <KeyHint label="Add task" keys={['↵']}>
            <Button size="sm" onClick={add}>
              Add task
            </Button>
          </KeyHint>
        )}
      </li>
    );
  }
  return (
    <li ref={row} aria-label="New task" className="scroll-mb-40 px-4 pt-3 pb-3">
      <div className="flex min-h-6 items-center gap-2">
        <Steps at={step} desk={false} />
        {name}
      </div>
      <div className="mt-2 flex items-center gap-2">
        {field}
        {more}
        {skip}
        {nextButton}
      </div>
      {step === 2 && (
        <Button className="mt-3 w-full" onClick={add}>
          Add task
        </Button>
      )}
    </li>
  );
}
