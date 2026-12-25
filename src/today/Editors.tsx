import { useEffect } from 'react';
import { useShortcuts } from '../app/shortcuts';
import { library, useLibrary } from '../store/library';
import type { Routine, Task } from '../store/model';
import { Button } from '../ui/Button';
import { KeyHint } from '../ui/Kbd';
import { CloseButton } from '../ui/overlays';
import { Overlay } from '../ui/parts';
import { ErrorLine } from './ErrorLine';
import { useAct } from './rows';
import { useTaskForm } from './TaskEditor';

/**
 * The editor's target: a task to change, or a new one (seeded with the name typed into quick-add). The
 * routine is the one it was opened from, since another can become active while the editor is open.
 */
export type Editing = { routine: Routine; task?: Task; title?: string; /** Tells one new task from the next, so each opens on its own form. */ key?: string };

function useEditor({ routine, task, title }: Editing, onClose: () => void, inspector = false) {
  const s = useLibrary();
  const { error, act } = useAct();
  const form = useTaskForm({
    routine: s.routines.find((r) => r.id === routine.id) ?? routine,
    task,
    title,
    inspector,
    onSave: (tasks) => {
      const change = task ? library.replaceTask(routine.id, task.id, tasks) : library.addTasks(routine.id, tasks);
      void act(change, 'This task').then((ok) => ok && onClose());
    },
  });
  // Named once the list shows another routine: the save won't appear there.
  const away = s.active === routine.id ? null : (s.routines.find((r) => r.id === routine.id) ?? routine).name;
  return { form, error, away };
}

export function EditorSheet({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const { form, error, away } = useEditor(editing, onClose);
  return (
    <Overlay
      open
      onClose={onClose}
      title={editing.task ? 'Edit task' : 'New task'}
      desk="side"
      footer={
        <div className="flex w-full flex-col gap-3">
          {error && <ErrorLine>{error}</ErrorLine>}
          <Button className="w-full" disabled={!form.valid} onClick={form.submit}>
            {form.submitLabel}
          </Button>
        </div>
      }
    >
      <div onKeyDown={form.onKeyDown}>
        {away && <p className="mb-5 line-clamp-2 text-subhead break-words text-label2">{away}</p>}
        {form.body}
      </div>
    </Overlay>
  );
}

type InspectorProps = {
  editing: Editing;
  /** An empty routine's own form, not written in yet: the page keeps its keys. */
  untouched: boolean;
  onClose: () => void;
  onPreview: (t: Task[]) => void;
  onChanged: (changed: boolean) => void;
};

export function InspectorEditor({ editing, untouched, onClose, onPreview, onChanged }: InspectorProps) {
  const { form, error, away } = useEditor(editing, onClose, true);
  const shown = editing.task || away || !form.valid ? [] : form.preview;
  const key = shown.map((t) => `${t.id}${t.title}${t.seconds}`).join();
  // The list previews a new task's rows where they will land, so not once it shows another routine; only re-send when they change.
  useEffect(() => onPreview(shown), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onPreview([]), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onChanged(form.changed));
  useShortcuts({ Escape: onClose }, { modal: !untouched });
  return (
    <div className="flex h-full flex-col" onKeyDown={form.onKeyDown}>
      {/* As the design: the heading scrolls with the form, the note grows into the room left, the actions stay put. */}
      <div className="thin-scroll relative min-h-0 flex-1 overflow-y-auto">
        <div className="flex min-h-full flex-col gap-5 px-6 pt-4 pb-6">
          <div className="flex min-h-12 items-center justify-between">
            <div className="min-w-0">
              <h2 className="text-title2 font-bold tracking-tight">{editing.task ? 'Edit task' : 'New task'}</h2>
              {away && <p className="line-clamp-2 text-subhead break-words text-label2">{away}</p>}
            </div>
            <KeyHint label="Close" keys={['Esc']} side="left">
              <CloseButton onClick={onClose} />
            </KeyHint>
          </div>
          {form.body}
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap gap-3 border-t border-sep p-5">
        {error && (
          <div className="w-full">
            <ErrorLine>{error}</ErrorLine>
          </div>
        )}
        <KeyHint label="Discard" keys={['Esc']} side="top">
          <button type="button" onClick={onClose} className="hover-fill flex h-12 items-center justify-center gap-2 rounded-full px-4 text-callout font-semibold text-label2">
            Discard
          </button>
        </KeyHint>
        <KeyHint label={form.submitLabel} keys={['⌘', '↵']} side="top" className="flex-1">
          <Button size="sm" className="w-full" disabled={!form.valid} onClick={form.submit}>
            {form.submitLabel}
          </Button>
        </KeyHint>
      </footer>
    </div>
  );
}
