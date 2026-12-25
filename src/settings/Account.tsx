/* Settings → Account.
   Local-first: signed out reads "Saved on this device" with the why in an ⓘ, and export / import work
   without an account. Signing in or creating an account happens in place, as a form with a Sign in | Create
   segment; signing out asks first, with its consequence inline. */
import { useEffect, useState } from 'react';
import { useAccount, type AccountState } from '../account/session';
import { useSync } from '../account/sync';
import { backOr, useSearch } from '../app/router';
import { Button } from '../ui/Button';
import { CircleNotch, CloudCheck, CloudSlash, DeviceMobile, SignOut, WarningCircle } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { useDesktop } from '../ui/media';
import { AccountForm, type Mode } from './AccountForm';
import { DataGroup } from './accountData';
import { Group, Row } from './rows';
import { SignOutConfirm } from './SignOutConfirm';

const DEVICE_TIP = 'Not synced. Everything works offline; an account keeps a copy of your practice off this device and on your other devices.';

export function Account() {
  const a = useAccount();
  const desk = useDesktop();
  // The form belongs to the signed-out state it opened in: signing in (here or in another tab) closes it,
  // and signing out later starts at the card again.
  // Setup's "Already use Daily Fret?" lands on the form itself, read once like any other opening.
  const asked = new URLSearchParams(useSearch()).get('form') === 'signin';
  const [opened, setOpened] = useState<{ mode: Mode; in: AccountState } | null>(() => (asked && a.status === 'signedout' ? { mode: 'signin', in: a } : null));
  const setForm = (mode: Mode) => setOpened({ mode, in: a });
  // Signed in on a form opened by a link (setup's, or a shared one): back to setup or on to Today, which waits for the
  // account's first read. Nothing renders meanwhile, so the profile doesn't flash before the page goes.
  const signedInFromAsk = asked && !!opened && a.status === 'signedin';
  useEffect(() => {
    if (signedInFromAsk) backOr('setup');
  }, [signedInFromAsk]);
  if (signedInFromAsk) return null;
  if (a.status === 'signedout' && opened?.in === a) return <AccountForm mode={opened.mode} onMode={setForm} desk={desk} />;
  if (desk) {
    return (
      // Side by side from a 48rem pane; under it (1024 to the 42rem-capped panes) the card would squeeze, so it stacks as the phone does.
      <div className="@container">
        <div className="grid gap-6 @3xl:grid-cols-[minmax(--spacing(68),1fr)_minmax(--spacing(80),--spacing(105))] @3xl:items-start">
          <div>{a.status === 'signedin' ? <SignedIn email={a.email} desk /> : <SignedOut desk onForm={setForm} />}</div>
          <DataGroup />
        </div>
      </div>
    );
  }
  // Phone: who, then the data; signed in, Sign out closes the page.
  return a.status === 'signedin' ? (
    <>
      <Profile email={a.email} desk={false} />
      <DataGroup />
      <SignOutGroup className="mt-6" />
    </>
  ) : (
    <>
      <SignedOut desk={false} onForm={setForm} />
      <DataGroup />
    </>
  );
}

function SignedOut({ desk, onForm }: { desk: boolean; onForm: (m: Mode) => void }) {
  const buttons = (
    <div className={`flex gap-3 *:flex-auto *:whitespace-nowrap ${desk ? 'mt-5' : 'mt-4'}`}>
      <Button flat size={desk ? 'desk' : 'md'} onClick={() => onForm('signin')}>Sign in</Button>
      <Button kind="tonal" size={desk ? 'desk' : 'md'} onClick={() => onForm('create')}>Create account</Button>
    </div>
  );
  // Desktop keeps the buttons inside the card; the phone sets them under it, full width.
  return (
    <>
      <div className={`rounded-card bg-cell card-edge ${desk ? 'p-5' : 'p-4'}`}>
        <div className="flex items-center gap-4">
          <span className={`grid shrink-0 place-items-center rounded-full bg-[color-mix(in_oklab,var(--tile-account)_22%,transparent)] text-(--tile-account) ${desk ? 'size-16' : 'size-14'}`}>
            <DeviceMobile size={desk ? 32 : 28} weight="fill" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <span className={`font-semibold ${desk ? 'text-title3' : 'text-body'}`}>Saved on this device</span>
            <InfoTip text={DEVICE_TIP} />
          </div>
        </div>
        {desk && buttons}
      </div>
      {!desk && buttons}
    </>
  );
}

function Profile({ email, desk }: { email: string; desk: boolean }) {
  return (
    <div className={`flex items-center gap-4 rounded-card bg-cell card-edge ${desk ? 'p-5' : 'p-4'}`}>
      <span className={`grid shrink-0 place-items-center rounded-full bg-(--tile-account) font-bold text-knob ${desk ? 'size-16 text-title1' : 'size-14 text-title2'}`} aria-hidden>
        {email.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <div className={`truncate font-semibold ${desk ? 'text-title3' : 'text-body'}`}>{email}</div>
        <SyncLine desk={desk} />
      </div>
    </div>
  );
}

function SignOutGroup({ className }: { className: string }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Group className={className}>
        <Row onClick={() => setConfirm(true)} icon={null} title={<span className="flex items-center gap-2 text-bad-text"><SignOut size={19} weight="bold" aria-hidden />Sign out</span>} />
      </Group>
      <SignOutConfirm open={confirm} onClose={() => setConfirm(false)} />
    </>
  );
}

const SignedIn = ({ email, desk }: { email: string; desk: boolean }) => (
  <>
    <Profile email={email} desk={desk} />
    <SignOutGroup className="mt-4" />
  </>
);

/** Where the copy in the account stands. */
function SyncLine({ desk }: { desk: boolean }) {
  const s = useSync();
  const size = desk ? 18 : 16;
  const [icon, text] =
    s === 'synced' ? [<CloudCheck key="i" size={size} weight="fill" className="text-ok" aria-hidden />, 'Synced']
    : s === 'syncing' ? [<CircleNotch key="i" size={size} weight="bold" className="animate-spin motion-reduce:animate-none" aria-hidden />, 'Syncing']
    : s === 'offline' ? [<CloudSlash key="i" size={size} aria-hidden />, 'Offline. Syncs when you’re back']
    : [<WarningCircle key="i" size={size} weight="fill" className="text-bad" aria-hidden />, 'Couldn’t sync. Retrying'];
  return (
    <div role="status" className={`mt-0.5 flex items-center gap-1.5 text-label2 ${desk ? 'mt-1 text-subhead' : 'text-footnote'}`}>
      {icon}
      <span>{text}</span>
    </div>
  );
}
