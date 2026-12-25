/* The account's entry in the Settings list, first, as iOS puts the Apple Account: who you are and whether the
   practice is synced, or the way to sign in. A footer row at the end of the list read as fine print. */
import { useAccount } from '../account/session';
import { useSync } from '../account/sync';
import { CaretRight, CircleNotch, CloudCheck, CloudSlash, UserCircle, WarningCircle } from '../ui/icons';

function useAccountLabel(big: boolean) {
  const a = useAccount();
  const sync = useSync();
  const box = big ? 'size-11' : 'size-7';
  if (a.status !== 'signedin') {
    return {
      title: 'Sign in',
      sub: <span className={big ? 'text-balance' : 'line-clamp-2 text-balance'}>Bring your Daily Fret practice across</span>,
      // The sidebar tile: solid like the signed-in initial, so it holds up in dark mode. The
      // Account page's faint phone disc stays there, where it means "saved on this device", not "you".
      avatar: (
        <span className={`grid shrink-0 place-items-center rounded-full bg-(--tile-account) text-knob ${box}`} aria-hidden>
          <UserCircle size={big ? 26 : 18} weight="fill" />
        </span>
      ),
    };
  }
  // Same marks as the Account page's sync line, so the state reads the same on both sides of the tap.
  const icon =
    sync === 'synced' ? <CloudCheck size={15} weight="fill" className="shrink-0 text-ok" aria-hidden />
    : sync === 'syncing' ? <CircleNotch size={15} weight="bold" className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
    : sync === 'offline' ? <CloudSlash size={15} className="shrink-0" aria-hidden />
    : <WarningCircle size={15} weight="fill" className="shrink-0 text-bad" aria-hidden />;
  const text = sync === 'synced' ? 'Synced' : sync === 'syncing' ? 'Syncing' : sync === 'offline' ? 'Offline' : 'Couldn’t sync';
  return {
    title: a.email,
    sub: (
      <>
        {icon}
        <span className="truncate">{text}</span>
      </>
    ),
    avatar: (
      <span className={`grid shrink-0 place-items-center rounded-full bg-(--tile-account) font-bold text-knob ${box} ${big ? 'text-headline' : 'text-footnote'}`} aria-hidden>
        {a.email.charAt(0).toUpperCase()}
      </span>
    ),
  };
}

/** Phone root: the account card heading the list, a card like the others with a larger avatar. */
export function AccountCard({ onOpen }: { onOpen: () => void }) {
  const l = useAccountLabel(true);
  return (
    <button type="button" onClick={onOpen} className="press hover-fill flex w-full items-center gap-3 rounded-card bg-cell p-3.5 text-left card-edge">
      {l.avatar}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body leading-tight font-semibold">
          <span className="sr-only">Account, </span>
          {l.title}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1 text-footnote leading-tight text-label2">{l.sub}</span>
      </span>
      <CaretRight size={16} weight="bold" className="-me-1 shrink-0 text-label3-graphic" aria-hidden />
    </button>
  );
}

/** Desktop list: the account first, above the sections, on its own hairline, sized like the section rows. */
export function AccountSideRow({ on: active, onOpen }: { on: boolean; onOpen: () => void }) {
  const l = useAccountLabel(false);
  return (
    <div className="mb-2.5 border-b border-sep/70 pb-2.5">
      <button
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => !active && onOpen()}
        className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left ${active ? 'is-selected' : 'hover-fill'}`}
      >
        {l.avatar}
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-body leading-tight ${active ? 'font-semibold' : ''}`}>
            <span className="sr-only">Account, </span>
            {l.title}
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1 text-footnote leading-tight text-label2">{l.sub}</span>
        </span>
      </button>
    </div>
  );
}
