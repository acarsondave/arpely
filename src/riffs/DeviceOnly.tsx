import { useAccount } from '../account/session';
import { APP_PATHS } from '../app/paths';
import { navigate } from '../app/router';
import { DeviceMobile } from '../ui/icons';

/** Signed out, a riff stays where it was made. Said where one is saved and where they're listed, so it isn't found missing on the other device. */
export function DeviceOnly({ signIn = false }: { signIn?: boolean }) {
  if (useAccount().status === 'signedin') return null;
  return (
    <p className="flex items-center gap-1.5 text-footnote text-label2">
      <DeviceMobile size={15} weight="bold" className="shrink-0" aria-hidden />
      Only on this device
      {signIn && (
        // `setup` brings the player back here once they're signed in, as it does for the setup screens.
        <button type="button" onClick={() => navigate(`${APP_PATHS.settings}?section=account&form=signin`, { state: { setup: true } })} className="press -my-3 h-11 px-1.5 font-semibold text-tint-text">Sign in</button>
      )}
    </p>
  );
}
