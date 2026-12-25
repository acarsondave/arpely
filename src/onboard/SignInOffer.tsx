/* First run offers a Daily Fret user the sign-in before building a new routine. Signing in starts moving their
   practice across (account/legacy); once it lands, Today has a routine and setup stops showing. Leaving for the form
   keeps setup open: back on Today without signing in, it picks up at the same step. Until a signed-in account's first
   read settles, SetupGate shows a hold in setup's place, so setup can't show and then vanish. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { retryFirstRead, useAccount, useFirstRead } from '../account/session';
import { useSync } from '../account/sync';
import { APP_PATHS } from '../app/paths';
import { navigate } from '../app/router';
import { CircleNotch, WarningCircle } from '../ui/icons';
import { holdInert } from '../ui/inert';
import { Logo } from '../ui/Logo';

export function SignInOffer({ desk }: { desk: boolean }) {
  const signedIn = useAccount().status === 'signedin';
  const { failed } = useFirstRead();
  // Setup is back without the practice: it says why, with a Retry when one can help. Retry's padding hangs outside (-mx-1).
  // Setup opens with focus on the line (data-focus-first), so it's read out; Tab goes on to Retry. The status
  // stays mounted (empty, out of the layout) while signed in, so a failure landing after "Start setting up now" is
  // announced too. The line fades in, so one that lands late or after a fast failed Retry shows it's new.
  // On desktop it hangs below the actions, out of the flow: the column is centred, so a line landing late would
  // otherwise push the title and Listen up under the pointer.
  if (signedIn) {
    const shown = `fx-fade text-subhead text-balance text-label2 ${desk ? 'absolute inset-x-0 top-full mt-6' : 'shrink-0 px-5 text-center'}`;
    return (
      <p className={failed ? shown : 'sr-only'}>
        <span role="status" tabIndex={failed ? -1 : undefined} data-focus-first={failed ? '' : undefined} className="outline-none">
          {failed && <WarningCircle size={18} weight="fill" className="me-1.5 inline align-[-0.2em] text-bad" aria-hidden />}
          {failed === 'move' ? 'Your Daily Fret practice didn’t come across. It’s still safe there.' : failed && 'Couldn’t check your account.'}
        </span>
        {failed === 'sync' && (
          <button type="button" onClick={retryFirstRead} className="press -mx-1 -my-2 h-11 rounded-full px-2 font-semibold text-tint-text">
            Retry
          </button>
        )}
      </p>
    );
  }
  // The button's padding hangs outside the text (-mx-2), so the 44px target leaves the words a word-space apart and centred.
  return (
    <p className={`flex flex-wrap items-center gap-x-1 text-subhead text-label2 ${desk ? 'mt-6' : 'shrink-0 justify-center px-5'}`}>
      Already use Daily Fret?
      <button
        type="button"
        onClick={() => navigate(`${APP_PATHS.settings}?section=account&form=signin`, { state: { setup: true } })}
        className="press -mx-2 -my-2 h-11 rounded-full px-2 font-semibold text-tint-text"
      >
        Sign in
      </button>
    </p>
  );
}

/** Setup, or the hold while a signed-in account's first read hasn't settled. Owns the subscriptions, so App doesn't. */
export function SetupGate({ children }: { children: ReactNode }) {
  const signedIn = useAccount().status === 'signedin';
  const read = useFirstRead();
  const offline = useSync() === 'offline';
  // A read that never settles (a blocked server) mustn't lock the app: setting up now lets go for this visit.
  const [skipped, setSkipped] = useState(false);
  // A sync failure (never mid-hold) offers Retry, whose hold must show. A failed move mustn't bring the hold back.
  if (skipped && read.failed === 'sync') setSkipped(false);
  return signedIn && !skipped && read.held ? <MoveHold offline={read.waiting || offline} now={read.asked} onSkip={() => setSkipped(true)} /> : children;
}

/** Stands in for setup until the practice lands (Today) or doesn't (setup, with the line above). */
function MoveHold({ offline, now, onSkip }: { offline: boolean; now: boolean; onSkip: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  // Portalled outside #root, which it makes inert, so screen readers still hear it; a dialog like setup, focus on its title.
  useEffect(() => {
    title.current?.focus();
    return holdInert(document.getElementById('root'));
  }, []);
  // The canvas covers setup at once; what's on it fades in only once the read is slow, so a fast one doesn't flash.
  // A tapped Retry already answered the tap, so its hold (`now`) fades in at once.
  return createPortal(
    <div role="dialog" aria-modal aria-labelledby="move-hold" className="fixed inset-0 z-50 bg-canvas text-label">
      <div className={`fx-hold-in ${now ? 'is-now' : ''} flex h-full flex-col items-center justify-center gap-4 px-8 text-center`}>
        <Logo size={52} />
        <div className="flex flex-col items-center gap-1.5">
          <h1 id="move-hold" ref={title} tabIndex={-1} className="text-title2 font-bold tracking-tight text-balance outline-none">
            Checking your account
          </h1>
          {/* One line in both states, so going offline and back doesn't move the stack. */}
          <p role="status" className="flex items-center gap-1.5 text-subhead whitespace-nowrap text-label2">
            <CircleNotch size={16} weight="bold" className="animate-spin motion-reduce:animate-none" aria-hidden />
            <span>{offline ? 'Offline. Waiting to connect' : 'Looking for your practice'}</span>
          </p>
        </div>
        <button type="button" onClick={onSkip} className="press mt-2 h-11 rounded-full px-4 text-subhead font-semibold text-tint-text">
          Start setting up now
        </button>
      </div>
    </div>,
    document.body,
  );
}
