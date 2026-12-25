import { useState } from 'react';
import { KeyHint } from '../ui/Kbd';
import { ArrowClockwise, ArrowsClockwise, CircleNotch, CloudCheck, CloudSlash, CloudWarning, DeviceMobile } from '../ui/icons';
import { useAccount } from '../account/session';
import { retrySync, useSync, type SyncStatus } from '../account/sync';
import { Button } from '../ui/Button';
import { useDesktop } from '../ui/media';
import { Popover } from '../ui/Popover';
import { applyUpdate, useUpdateReady } from './update';

/** The header cluster's round button: the update, setup and sync pills and the settings link share it. */
export const pill = 'press flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full';

/** Healthy states are a glyph only; a word appears only when something is wrong. */
const SYNC: Record<SyncStatus, { Icon: typeof CloudCheck; word?: string; sr: string; spin?: boolean }> = {
  synced: { Icon: CloudCheck, sr: 'Synced to your account' },
  syncing: { Icon: ArrowsClockwise, sr: 'Syncing', spin: true },
  offline: { Icon: CloudSlash, word: 'Offline', sr: 'Offline. Saved on this device, syncs when you reconnect' },
  failed: { Icon: CloudWarning, word: 'Not synced', sr: 'Not synced. Saved on this device, retrying' },
};
const DEVICE = { Icon: CloudCheck, word: undefined, sr: 'Saved on this device only', spin: false };

export function SyncPill() {
  const desk = useDesktop();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const account = useAccount();
  const sync = useSync();
  const on = account.status === 'signedin';
  const { Icon, word, sr, spin } = on ? SYNC[sync] : DEVICE;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        aria-label={sr}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className={`${pill} ${word ? 'gap-1.5 bg-cell2 px-3 text-label' : 'w-11 text-label2'} ${anchor ? 'ring-2 ring-tint ring-inset' : ''}`}
      >
        <Icon size={word ? 18 : 23} className={spin ? 'animate-spin motion-reduce:animate-none' : undefined} aria-hidden />
        {word && <span className="text-subhead font-semibold whitespace-nowrap">{word}</span>}
      </button>
      <Popover anchor={anchor} onClose={() => setAnchor(null)} label={on ? 'Sync details' : 'This device'} align="end" width={on ? 320 : 300}>
        {on ? (
          <div className="pt-2">
            <div className="flex min-h-12 items-center gap-3 px-4">
              <CloudCheck size={20} className="shrink-0 text-label2" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-callout">{account.email}</span>
            </div>
            <div className="flex min-h-12 items-center gap-3 px-4 pb-2">
              <Icon size={20} className="shrink-0 text-label2" aria-hidden />
              <span className="flex-1 text-callout">{sr}</span>
            </div>
            {sync === 'failed' && (
              <div className="px-3 pt-1 pb-3">
                <Button kind="tonal" size={desk ? 'desk' : 'md'} className="w-full" onClick={retrySync}>
                  <ArrowClockwise size={18} weight="bold" aria-hidden />
                  Retry
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex gap-3 p-4">
            <DeviceMobile size={22} className="shrink-0 text-label2" aria-hidden />
            <div>
              <p className="text-callout font-semibold">This device</p>
              <p className="mt-1 text-subhead text-label2">Routines and results are saved in this browser, on this device only.</p>
            </div>
          </div>
        )}
      </Popover>
    </>
  );
}

/** Shown once a new version has installed and the app is not on a quiet Today (update.ts applies it there). Reloading is the user's call, never forced mid-practice. */
export function UpdatePill({ iconOnly = false, hint = false }: { iconOnly?: boolean; hint?: boolean }) {
  const ready = useUpdateReady();
  const [updating, setUpdating] = useState(false);
  if (!ready) {
    // An accepted version that went redundant hides the pill; the next one must offer Update, not a stuck spinner.
    if (updating) setUpdating(false);
    return null;
  }
  // Icon only when asked (a phone header that also carries the capo chip) or under 360px, so the
  // cluster stays inside its insets and leaves the compact title room. The aria-label keeps the name.
  const squeeze = iconOnly ? 'w-11 px-0' : 'pr-3.5 pl-3 max-narrow:w-11 max-narrow:px-0';
  const label = iconOnly ? 'sr-only' : 'max-narrow:sr-only';
  if (updating) {
    return (
      <span role="status" className={`flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-cell2 text-subhead font-semibold text-label2 ${squeeze}`}>
        <CircleNotch size={18} weight="bold" className="animate-spin motion-reduce:animate-none" aria-hidden />
        <span className={label}>Updating</span>
      </span>
    );
  }
  const button = (
    <button
      type="button"
      aria-label="Update Arpely to the new version"
      onClick={() => {
        setUpdating(true);
        applyUpdate();
      }}
      className={`${pill} fx-pop bg-tint text-on-tint ${squeeze}`}
    >
      <ArrowClockwise size={18} weight="bold" aria-hidden />
      <span className={`text-subhead font-semibold ${label}`}>Update</span>
    </button>
  );
  return hint ? <KeyHint label="Update Arpely" side="right">{button}</KeyHint> : button;
}
