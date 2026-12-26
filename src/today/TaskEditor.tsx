import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { useDesktop } from '../ui/media';
import { CaretDown, Plus, X } from '../ui/icons';
import { drillChordsOf, useLibrary } from '../store/library';
import { clock, DRILLS, drillOf, NOTE_MAX, PATTERN_BPM, TASK_LIMIT, TITLE_MAX, type DrillKind, type Routine, type Task } from '../store/model';
import { draftOf, savedAs, splitDraft, type TaskDraft } from '../store/editTask';
import { InfoTip } from '../ui/InfoTip';
import { DrillTile, Field, Stepper } from '../ui/parts';
import { MenuList, Popover } from '../ui/Popover';
import { BUILT_IN } from '../audio/pattern';
import { useSavedPatterns } from '../app/strumPatterns';

const SAVES_AS_TIP = 'One exercise per task, so each gets its own score and can be ticked on its own in Quick.';

type TaskForm = {
  body: ReactNode;
  /** "Add task", "Add 3 tasks" or "Save". */
  submitLabel: string;
  valid: boolean;
  changed: boolean; // From how it opened.
  preview: Task[];
  submit: () => void;
  onKeyDown: (e: KeyboardEvent) => void;
};

/**
 * The task editor's state and fields (B4-B6). The caller frames it: a sheet on the phone, the
 * inspector on desktop, where the list itself previews the save. `onSave` gets the split tasks.
 */
export function useTaskForm({
  routine,
  task,
  title = '',
  onSave,
  inspector = false,
}: {
  routine: Routine;
  task?: Task;
  title?: string;
  onSave: (tasks: Task[]) => void;
  /** Desktop's inspector look: wells in cell white, minutes as a row, the note filling the pane. */
  inspector?: boolean;
}): TaskForm {
  const [d, setD] = useState<TaskDraft>(() => draftOf(task, title));
  const desktop = useDesktop();
  const [first, setFirst] = useState<string | null>(null);
  const [drillAnchor, setDrillAnchor] = useState<HTMLElement | null>(null);
  // Preview ids are positional so the preview rows keep their identity between keystrokes; the
  // save swaps in real ids.
  const [prefix] = useState(() => crypto.randomUUID());
  let n = 0;
  const preview = splitDraft(d, () => `${prefix}-${n++}`);
  const set = (p: Partial<TaskDraft>) => setD((x) => ({ ...x, ...p }));
  const pairs = d.pairs ?? [];
  const blocks = d.blocks ?? [];
  const room = TASK_LIMIT - routine.tasks.length + (task ? 1 : 0);
  const valid =
    preview.length <= room &&
    (d.drill === 'changes' ? pairs.length > 0 || d.title.trim() !== '' : d.title.trim() !== '') &&
    (d.drill !== 'pattern' || (blocks.length > 0 && (blocks.length === 1 || blocks.every((b) => b.name.trim() !== ''))));
  const chords = drillChordsOf(useLibrary(), routine);
  const patterns = [...BUILT_IN, ...useSavedPatterns()].map((p) => p.name);

  const pick = (c: string) => {
    if (first === null) return setFirst(c);
    if (first !== c && !pairs.some(([a, b]) => (a === first && b === c) || (a === c && b === first))) set({ pairs: [...pairs, [first, c]] });
    setFirst(null);
  };

  const chooseDrill = (drill: DrillKind) =>
    drill !== d.drill &&
    set({
      drill,
      ...(drill === 'pattern' && blocks.length === 0 ? { blocks: [{ name: 'Pattern 1', seconds: d.seconds }], tempo: d.tempo ?? 80 } : {}),
    });

  const submit = () => valid && onSave(savedAs(task, d, patterns));

  const minutes = <Stepper label="minutes" unit={inspector ? undefined : 'min'} value={Math.round(d.seconds / 60)} min={1} max={60} onChange={(m) => set({ seconds: m * 60 })} fill={inspector ? 'cell' : 'cell2'} />;
  const minutesLabel = d.drill === 'changes' && pairs.length > 1 ? 'Minutes each' : 'Minutes';

  const body = (
    <div className={inspector ? 'flex min-h-0 flex-1 flex-col gap-5' : 'flex flex-col gap-5'}>
      <Field label={d.drill === 'changes' ? 'Name (optional)' : 'Name'} desk={inspector}>
        <input
          className={inspector ? 'field field-cell font-medium' : 'field'}
          value={d.title}
          maxLength={TITLE_MAX}
          placeholder={d.drill === 'changes' ? 'e.g. Module 6 Changes' : 'e.g. Spider walk'}
          aria-label="Name"
          list={d.drill === 'pattern' ? 'pattern-names' : undefined}
          // A phone sheet waits for a tap: the keyboard rising mid-entrance shoves the sheet up.
          autoFocus={!task && desktop}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <Field label="Live drill" desk={inspector} tip={inspector ? undefined : <InfoTip text="A live drill listens and scores the task. Timer only runs the clock." />}>
        <button
          type="button"
          aria-haspopup="menu"
          onClick={(e) => setDrillAnchor(e.currentTarget)}
          className={inspector ? 'hover-lift card-edge flex min-h-14 w-full items-center gap-3 rounded-card bg-cell pr-4 pl-3 text-left' : 'field press flex items-center gap-3 text-left'}
        >
          <DrillTile drill={d.drill} size={inspector ? 34 : 28} />
          <span className={inspector ? 'flex-1 text-body font-medium' : 'flex-1'}>{drillOf(d.drill).label}</span>
          <CaretDown size={16} weight="bold" className="text-label2" aria-hidden />
        </button>
        <Popover anchor={drillAnchor} onClose={() => setDrillAnchor(null)} label="Live drill" role="menu" width={300}>
          <div className="max-h-96 overflow-y-auto">
            <MenuList
              onClose={() => setDrillAnchor(null)}
              groups={[DRILLS.map((x) => ({ label: x.label, icon: <DrillTile drill={x.kind} size={22} />, checked: x.kind === d.drill, run: () => chooseDrill(x.kind) }))]}
            />
          </div>
        </Popover>
      </Field>

      {d.drill === 'changes' && (
        <Field label="Pairs" tip={<InfoTip text="Tap two chords to add a pair. Each pair is timed and counted on its own." />}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Chords">
            {chords.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={first === c}
                onClick={() => pick(c)}
                className={`press num h-10 min-w-11 rounded-xl px-3 text-callout font-bold ${first === c ? 'bg-tint text-on-tint' : 'bg-cell2'}`}
              >
                {c}
              </button>
            ))}
          </div>
          {pairs.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Pairs">
              {pairs.map(([a, b]) => (
                <li key={`${a}-${b}`} className="flex h-9 items-center gap-1 rounded-full bg-cell2 pr-1 pl-3 text-subhead font-semibold">
                  <span className="num">
                    {a} ↔ {b}
                  </span>
                  <button type="button" aria-label={`Remove ${a} ↔ ${b}`} onClick={() => set({ pairs: pairs.filter((p) => p[0] !== a || p[1] !== b) })} className="grid size-8 place-items-center text-label2">
                    <X size={14} weight="bold" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Field>
      )}

      {d.drill === 'pattern' && (
        <>
          <Field label="Tempo">
            <Stepper label="tempo" unit="bpm" value={d.tempo ?? PATTERN_BPM} min={40} max={220} step={5} onChange={(tempo) => set({ tempo })} />
          </Field>
          <datalist id="pattern-names">{patterns.map((p) => <option key={p} value={p} />)}</datalist>
          <Field label="Blocks">
            <ul className="flex flex-col gap-2">
              {blocks.map((b, i) => (
                <li key={i} className="flex items-center gap-2">
                  <input
                    className="field flex-1"
                    aria-label={`Block ${i + 1} name`}
                    list="pattern-names"
                    value={b.name}
                    maxLength={40}
                    onChange={(e) => set({ blocks: blocks.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                  />
                  <Stepper
                    label={`block ${i + 1} minutes`}
                    unit="min"
                    value={Math.round(b.seconds / 60)}
                    min={1}
                    max={60}
                    onChange={(m) => set({ blocks: blocks.map((x, j) => (j === i ? { ...x, seconds: m * 60 } : x)) })}
                  />
                  {blocks.length > 1 && (
                    <button type="button" aria-label={`Remove block ${i + 1}`} onClick={() => set({ blocks: blocks.filter((_, j) => j !== i) })} className="grid size-11 place-items-center text-label2">
                      <X size={16} weight="bold" aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => set({ blocks: [...blocks, { name: `Pattern ${blocks.length + 1}`, seconds: 60 }] })}
              className="press mt-2 flex h-11 items-center gap-2 rounded-full px-3 text-subhead font-semibold text-tint-text"
            >
              <Plus size={16} weight="bold" aria-hidden />
              Add block
            </button>
          </Field>
        </>
      )}

      {d.drill !== 'pattern' &&
        (inspector ? (
          <div className="card-edge flex min-h-14 items-center justify-between rounded-card bg-cell pr-1 pl-4">
            <span className="text-body">{minutesLabel}</span>
            {minutes}
          </div>
        ) : (
          <Field label={minutesLabel}>{minutes}</Field>
        ))}

      <Field label="Note" desk={inspector} grow={inspector}>
        <textarea
          className={inspector ? 'field field-cell h-full min-h-24 flex-1' : 'field min-h-20 resize-none'}
          aria-label="Note"
          value={d.note}
          maxLength={NOTE_MAX}
          placeholder="e.g. Start at the 1st fret, alternate picking"
          onChange={(e) => set({ note: e.target.value })}
        />
      </Field>

      {preview.length > 1 && (
        <Field label={`Saves as ${preview.length} tasks`} tip={<InfoTip text={SAVES_AS_TIP} />}>
          <ul className="overflow-hidden rounded-card bg-cell2/60">
            {preview.map((t, i) => (
              <li key={t.id} className={`flex min-h-11 items-center gap-3 px-4 ${i ? 'hair-t' : ''}`}>
                <DrillTile drill={t.drill} size={24} />
                <span className="min-w-0 flex-1 truncate text-subhead">{t.title}</span>
                <span className="num text-subhead text-label2">{clock(t.seconds)}</span>
              </li>
            ))}
          </ul>
        </Field>
      )}
      {preview.length > room && (
        <p role="alert" className="text-footnote text-bad">
          A routine holds up to {TASK_LIMIT} tasks. This would add {preview.length}; {Math.max(0, room)} fit.
        </p>
      )}
    </div>
  );

  return {
    body,
    submitLabel: task ? 'Save' : preview.length > 1 ? `Add ${preview.length} tasks` : 'Add task',
    valid,
    changed: JSON.stringify(d) !== JSON.stringify(draftOf(task, title)),
    preview,
    submit,
    onKeyDown: (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        submit();
      }
    },
  };
}
