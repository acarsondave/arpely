import { useSyncExternalStore } from 'react';

/** Sign-ins still on their way, from asking until Firebase reports the user: until then `signedout` doesn't mean no account. */
const pending = new Set<object>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

export const signingIn = (): boolean => pending.size > 0;
export const useSigningIn = () => useSyncExternalStore(subscribe, signingIn, () => false);

/** Not over on success: the call can return before Firebase reports the user, and in between nothing has changed here. */
export function arriving(attempt: Promise<void>): Promise<void> {
  const mine = {};
  pending.add(mine);
  changed();
  return attempt.catch((err: unknown) => {
    // Only this try is over: another, asked before or since, can still bring a user.
    pending.delete(mine);
    changed();
    throw err;
  });
}

/** Firebase reported a user. */
export function arrived() {
  pending.clear();
  changed();
}
