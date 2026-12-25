import { useState } from 'react';
import { FAILURE_TEXT, failureOf } from '../account/failure';
import { signOut } from '../account/session';
import { Button } from '../ui/Button';
import { CircleNotch, SignOut } from '../ui/icons';
import { useDesktop } from '../ui/media';
import { DeskDialog } from '../ui/overlays';

export function SignOutConfirm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const desk = useDesktop();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true);
    setError(null);
    signOut().then(
      () => {
        setBusy(false);
        onClose();
      },
      (err: unknown) => {
        setBusy(false);
        setError(FAILURE_TEXT[failureOf(err)]);
      },
    );
  };
  const stay = (
    <Button kind="tonal" size={desk ? 'desk' : 'md'} disabled={busy} onClick={onClose} className="w-full">
      Stay signed in
    </Button>
  );
  const out = (
    <Button kind="end" size={desk ? 'desk' : 'md'} disabled={busy} onClick={go} className="w-full" aria-busy={busy}>
      {busy && <CircleNotch size={18} weight="bold" className="animate-spin motion-reduce:animate-none" aria-hidden />}
      {busy ? 'Signing out' : 'Sign out'}
    </Button>
  );
  return (
    // Centred on the phone too, not a sheet: a yes/no about the account.
    <DeskDialog open={open} onClose={() => !busy && onClose()} title="Sign out?" size={desk ? 'sm' : 'xs'} bare describedBy="signout-what">
      <div className={`flex flex-col items-center text-center ${desk ? 'px-7 pt-7 pb-6' : 'p-5'}`}>
        <span className={`grid place-items-center rounded-full bg-cell2 text-label ${desk ? 'size-14' : 'size-12'}`}>
          <SignOut size={desk ? 26 : 24} weight="bold" aria-hidden />
        </span>
        <h2 className={`mt-3 font-bold tracking-tight ${desk ? 'mt-4 text-title2' : 'text-title3'}`}>Sign out?</h2>
        <p id="signout-what" className="mt-1 text-subhead text-label2">Practice on this device stops syncing.</p>
        {error && <p role="alert" className="mt-3 text-footnote text-bad">{error}</p>}
        {/* Desktop puts the safe choice first in reading order; the phone stacks the action on top, as iOS does. */}
        <div className={`mt-5 w-full ${desk ? 'mt-6 grid grid-cols-2 gap-3' : 'flex flex-col gap-2.5'}`}>
          {desk ? <>{stay}{out}</> : <>{out}{stay}</>}
        </div>
      </div>
    </DeskDialog>
  );
}
