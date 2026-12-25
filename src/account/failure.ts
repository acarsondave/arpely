/** Why a sign-in or create failed, as the form says it. */
export type AccountFailure = 'wrong' | 'taken' | 'weak' | 'email' | 'offline' | 'busy' | 'off' | 'unsynced' | 'unknown';

export class AccountError extends Error {
  readonly failure: AccountFailure;
  constructor(failure: AccountFailure, cause?: unknown) {
    super(failure, { cause });
    this.failure = failure;
  }
}

/** The form's one line for each failure. */
export const FAILURE_TEXT: Record<AccountFailure, string> = {
  wrong: 'Wrong email or password',
  taken: 'That email already has an account. Sign in instead',
  weak: 'Use 8 or more characters',
  email: 'Check the email address',
  offline: 'No connection. Try again when you’re online',
  busy: 'Too many tries. Wait a minute and try again',
  off: 'Accounts aren’t switched on in this build yet',
  unsynced: 'Practice here hasn’t uploaded yet. Try again online, or export it first',
  unknown: 'Something went wrong. Try again',
};

/** Firebase's error codes, folded into what the person can do about them. */
export function failureOf(err: unknown): AccountFailure {
  if (err instanceof AccountError) return err.failure;
  const code = typeof err === 'object' && err && 'code' in err ? String(err.code) : '';
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials'].includes(code)) return 'wrong';
  if (code === 'auth/email-already-in-use') return 'taken';
  if (code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements') return 'weak';
  if (code === 'auth/invalid-email' || code === 'auth/missing-email') return 'email';
  if (code === 'auth/network-request-failed') return 'offline';
  if (code === 'auth/too-many-requests') return 'busy';
  return 'unknown';
}
