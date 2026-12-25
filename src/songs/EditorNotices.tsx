import { useEffect, useRef, useState } from 'react';
import { ArrowCounterClockwise, Trash, WarningCircle } from '../ui/icons';
import { Button } from '../ui/Button';
import { DeskDialog } from '../ui/overlays';

/* What the song editor says before anything is lost: deleting, restoring, and a newer edit from elsewhere. */

export const badBtn = 'press flex h-11 shrink-0 items-center gap-2 rounded-full bg-bad px-4 text-callout font-semibold text-on-bad';
export const alertBox = 'rounded-card bg-bad/10 shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--bad)_45%,transparent)]';

/** Delete for good, or back to the original for a built-in song: irreversible, so the phone's confirm opens inline where the button was, and desktop's is a dialog. */
export function DeleteZone({ title, builtIn, onDelete, desk }: { title: string; builtIn: boolean; /** False when it couldn't: the confirm closes, so the reason on screen isn't behind it. */ onDelete: () => Promise<boolean>; desk: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const zone = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirm && !desk) zone.current?.scrollIntoView({ block: 'end' });
  }, [confirm, desk]);
  const ask = builtIn ? 'Go back to the original?' : `Delete ${title || 'this song'} for good?`;
  const cost = builtIn ? 'Your changes to the chart and any timing you made for them will be removed.' : 'Its chart and timing go too.';
  const Mark = builtIn ? ArrowCounterClockwise : Trash;
  const actions = (
    <>
      <Button kind="plain" size="desk" onClick={() => setConfirm(false)}>
        Cancel
      </Button>
      <button type="button" onClick={async () => (await onDelete()) || setConfirm(false)} className={badBtn}>
        <Mark size={18} aria-hidden />
        {builtIn ? 'Restore' : 'Delete'}
      </button>
    </>
  );
  const trigger = (
    <button type="button" onClick={() => setConfirm(true)} className="press hover-fill flex h-11 items-center gap-2 self-start rounded-full px-4 text-callout font-semibold text-bad">
      <Mark size={18} aria-hidden />
      {builtIn ? 'Restore original' : 'Delete song'}
    </button>
  );
  if (desk) {
    return (
      <>
        {trigger}
        <DeskDialog open={confirm} onClose={() => setConfirm(false)} size="sm" title={ask} footer={actions}>
          <p className="px-6 pb-5 text-body text-label2">{cost}</p>
        </DeskDialog>
      </>
    );
  }
  if (!confirm) return trigger;
  return (
    <div ref={zone} role="alert" className={`b3-in scroll-mb-6 p-4 ${alertBox}`}>
      <div className="flex items-center gap-2 text-body font-semibold">
        <WarningCircle size={20} weight="bold" className="shrink-0 text-bad" aria-hidden />
        {ask}
      </div>
      <div className="mt-1 text-subhead text-label2">{cost}</div>
      <div className="mt-3 flex gap-2.5">{actions}</div>
    </div>
  );
}

/** A newer edit of the song has synced in under the draft. Save waits until the reader picks one. */
export function NewerEditNotice({ onNewer, onDraft, desk }: { onNewer: () => void; onDraft: () => void; desk: boolean }) {
  return (
    <div role="alert" className={`b3-in mx-4 mb-3 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 p-4 ${desk ? 'mt-3' : 'mt-1'} ${alertBox}`}>
      <div className="min-w-60 flex-1">
        <div className="flex items-center gap-2 text-body font-semibold">
          <WarningCircle size={20} weight="bold" className="shrink-0 text-bad" aria-hidden />
          This song has a newer edit
        </div>
        <div className="mt-1 text-subhead text-label2">Using it discards your draft. If you keep your draft, saving replaces the newer edit.</div>
      </div>
      <div className="flex min-w-60 flex-1 gap-2.5 sm:min-w-0 sm:flex-none">
        <Button kind="tonal" size="desk" onClick={onNewer} className="flex-1 whitespace-nowrap">
          Use newer
        </Button>
        <Button kind="tonal" size="desk" onClick={onDraft} className="flex-1 whitespace-nowrap">
          Keep draft
        </Button>
      </div>
    </div>
  );
}
