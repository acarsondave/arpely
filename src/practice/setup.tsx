import type { ReactNode } from 'react';
import { Check, Play } from '../ui/icons';
import { clock } from '../store/model';
import { useShortcuts } from '../app/shortcuts';
import { useDesktop } from '../ui/media';
import { Act, CloseButton, Page, Stage, Top } from './frame';

/**
 * The scaffold every drill's setup fills in. Phone: the options, then Start under them. Desktop: the
 * options on the left and a still of the drill they build on the right, Start under the options.
 * Errors sit above Start, inline; how-to goes in an InfoTip inside the form.
 */
export function Setup({ title, form, preview, error, disabled, save, seconds, onStart, onClose }: { title: string; seconds?: number; form: ReactNode; preview: ReactNode; error?: ReactNode; disabled?: boolean; save?: boolean; onStart: () => void; onClose: () => void }) {
  const desk = useDesktop();
  // Enter is what the Start hint promises. A chip reached by keyboard keeps Enter as its own press; one
  // just clicked hands it to Start and keeps its focus, so arrows still move along its group (shortcuts.ts).
  // Esc is the close button's key, so it leaves the setup the same way (Any drill: back to the picker).
  useShortcuts({ Enter: disabled ? undefined : onStart, Escape: onClose }, { modal: false });
  // Edit chords keeps the task as it is in the routine and saves; it never starts the task.
  const start = <Act kind="primary" icon={save ? <Check size={22} weight="bold" aria-hidden /> : <Play size={22} weight="fill" aria-hidden />} label={save ? 'Save' : seconds ? `Start ${clock(seconds)}` : 'Start'} keys="Enter" disabled={disabled} onClick={onStart} />;
  if (desk) {
    return (
      <Page>
        <Top title={title} extra={<CloseButton onClick={onClose} />} />
        <div className="grid min-h-0 flex-1 gap-6 pt-4" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.1fr)' }}>
          <div className="flex min-h-0 flex-col justify-center">
            <div className="thin-scroll mx-auto flex min-h-0 w-full max-w-(--setup-form-w) flex-col gap-7 overflow-y-auto py-2">
              {form}
            </div>
            <div className="mx-auto flex w-full max-w-(--setup-form-w) shrink-0 flex-col items-center gap-2 pt-8">
              {/* Reserved, so a refusal doesn't nudge the centred form. */}
              <div className="min-h-(--setup-error-h) text-center">{error}</div>
              <div className="flex w-full">{start}</div>
            </div>
          </div>
          <Stage label="Preview">{preview}</Stage>
        </div>
      </Page>
    );
  }
  return (
    <Page>
      <div className="flex items-center gap-3">
        <CloseButton onClick={onClose} />
        <h1 className="min-w-0 flex-1 truncate text-center text-body font-bold">{title}</h1>
        <span className="size-11 shrink-0" aria-hidden />
      </div>
      {/* Centred in all the space above Start, which closes the page with no gap. A refusal sits in the scroller's slot-tall bottom padding: it never moves the form, and a one-line refusal (all refusal copy fits one line at 320) never covers its last row. fade-bottom: a short phone's last row fades, not cut; while a refusal shows, rows fade out just above it instead, so red text never lies over a row mid-scroll. */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className={`thin-scroll ${error ? 'fade-refusal' : 'fade-bottom'} flex min-h-0 flex-1 flex-col justify-center-safe gap-6 overflow-y-auto scroll-py-[calc(var(--setup-error-h)+--spacing(4))] py-[calc(var(--setup-error-h)+--spacing(4))]`}>{form}</div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 pb-3 text-center">{error}</div>
      </div>
      <div className="flex w-full shrink-0">{start}</div>
    </Page>
  );
}
