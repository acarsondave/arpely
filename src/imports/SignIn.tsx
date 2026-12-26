import { APP_PATHS } from '../app/paths';
import { Link } from '../app/router';
import { buttonClass } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { DeviceMobile } from '../ui/icons';

/** Signing in is what brings a lesson from a phone to the computer that imports it. */
export const SignIn = ({ children }: { children: string }) => (
  <Link to={`${APP_PATHS.settings}?section=account`} className={`${buttonClass()} w-full`}>{children}</Link>
);
/** The same at the top of a phone's list. */
export const SignInFirst = () => (
  <EmptyState icon={<DeviceMobile size={26} aria-hidden />} title="Sign in to send lessons" action={<SignIn>Sign in</SignIn>}>
    Your computer turns them into songs.
  </EmptyState>
);
