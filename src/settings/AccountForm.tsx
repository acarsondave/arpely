/* The account forms: Sign in | Create account, and the reset a forgotten password needs. */
import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react';
import { deviceOwned } from '../account/deviceOwner';
import { FAILURE_TEXT, failureOf, type AccountFailure } from '../account/failure';
import { createAccount, MIN_PASSWORD, resetPassword, signIn } from '../account/session';
import { Button } from '../ui/Button';
import { CircleNotch, Envelope } from '../ui/icons';
import { Logo } from '../ui/Logo';
import { Seg } from '../ui/Seg';
import { FormError } from './FormError';

export type Mode = 'signin' | 'create';

const formClass = (desk: boolean) => (desk ? 'mx-auto mt-4 w-full max-w-110 rounded-card bg-cell p-7 card-edge' : 'mx-auto w-full max-w-105');
const fieldClass = (desk: boolean) => (desk ? 'field min-h-12.5 bg-cell2' : 'field field-cell min-h-12.5');

function EmailField({ inputRef, desk, value, onChange, disabled, bad }: { inputRef: Ref<HTMLInputElement>; desk: boolean; value: string; onChange: (v: string) => void; disabled: boolean; bad: boolean }) {
  return (
    <>
      <label className="mb-1.5 block px-1 text-footnote font-semibold text-label2" htmlFor="acct-em">Email address</label>
      <input
        ref={inputRef}
        id="acct-em"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        className={fieldClass(desk)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-invalid={bad || undefined}
        aria-describedby={bad ? 'acct-err' : undefined}
      />
    </>
  );
}

/** Forgot password: one email field, then where the link went. It never says whether the address has an account. */
function ResetForm({ email, onEmail, onBack, desk }: { email: string; onEmail: (v: string) => void; onBack: () => void; desk: boolean }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<AccountFailure | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);
  // After a failure too: the field was disabled while sending, which drops its focus.
  useEffect(() => (sent ? sentRef : emailRef).current?.focus(), [sent, failure]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFailure(null);
    resetPassword(email).then(
      () => {
        setBusy(false);
        setSent(true);
      },
      (err: unknown) => {
        setBusy(false);
        setFailure(failureOf(err));
      },
    );
  };
  const size = desk ? 'desk' : 'md';
  if (sent) {
    return (
      <div className={`${formClass(desk)} text-center`}>
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-cell2 text-label">
          <Envelope size={26} weight="fill" aria-hidden />
        </span>
        <h2 ref={sentRef} tabIndex={-1} aria-describedby="acct-sent" className="mt-4 text-title2 font-bold tracking-tight outline-none">Check your email</h2>
        <p id="acct-sent" className="mt-1 text-subhead break-words text-label2">If {email.trim()} has an account, a reset link is on its way. It can land in spam.</p>
        <Button flat size={size} onClick={onBack} className="mt-6 w-full">Back to sign in</Button>
        <Button kind="tonal" size={size} onClick={() => setSent(false)} className="mt-3 w-full">Use another email</Button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate aria-labelledby="acct-reset" className={formClass(desk)}>
      <h2 id="acct-reset" className="mb-5 px-1 text-title2 font-bold tracking-tight">Reset password</h2>
      <EmailField inputRef={emailRef} desk={desk} value={email} onChange={onEmail} disabled={busy} bad={failure === 'email'} />
      {failure && <FormError>{FAILURE_TEXT[failure]}</FormError>}
      <Button type="submit" flat size={size} disabled={busy || !email.trim()} aria-busy={busy} className="mt-5 w-full">
        {busy && <CircleNotch size={18} weight="bold" className="animate-spin motion-reduce:animate-none" aria-hidden />}
        {busy ? 'Sending link' : 'Send reset link'}
      </Button>
      <Button kind="tonal" size={size} disabled={busy} onClick={onBack} className="mt-3 w-full">Back to sign in</Button>
    </form>
  );
}

export function AccountForm({ mode, onMode, desk }: { mode: Mode; onMode: (m: Mode) => void; desk: boolean }) {
  const [email, setEmail] = useState('');
  const [forgot, setForgot] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<AccountFailure | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const create = mode === 'create';
  // Back from the reset form too, which replaces this one.
  useEffect(() => {
    if (!forgot) emailRef.current?.focus();
  }, [forgot]);
  // The fields are disabled while signing in, which drops their focus.
  useEffect(() => {
    if (failure) (failure === 'email' || failure === 'taken' ? emailRef : passwordRef).current?.focus();
  }, [failure]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFailure(null);
    (create ? createAccount : signIn)(email, password).then(
      () => setBusy(false),
      (err: unknown) => {
        setBusy(false);
        setFailure(failureOf(err));
      },
    );
  };
  // A failure about the email marks the email; every other one marks the password.
  const onEmail = failure === 'email' || failure === 'taken';
  const err = failure && <FormError>{FAILURE_TEXT[failure]}</FormError>;
  if (forgot) return <ResetForm email={email} onEmail={setEmail} onBack={() => setForgot(false)} desk={desk} />;
  return (
    <form onSubmit={submit} noValidate className={formClass(desk)}>
      {desk && (
        <div className="mb-6 flex justify-center">
          <Logo size={44} />
        </div>
      )}
      <Seg
        label="Account"
        tone="neutral"
        className={desk ? 'mb-6 w-full' : 'mb-5 w-full'}
        options={[{ value: 'signin', label: 'Sign in' }, { value: 'create', label: 'Create account' }]}
        value={mode}
        onChange={(m) => {
          setFailure(null);
          onMode(m);
        }}
      />
      <EmailField inputRef={emailRef} desk={desk} value={email} onChange={setEmail} disabled={busy} bad={onEmail} />
      {onEmail && err}
      {/* The field comes before "Forgot password?" in the source, so Tab goes from the email straight to it. */}
      <div className="mt-4 grid grid-cols-[1fr_auto] items-center gap-y-1.5">
        <label className="ml-1 text-footnote font-semibold text-label2" htmlFor="acct-pw">Password</label>
        <input
          ref={passwordRef}
          id="acct-pw"
          type="password"
          autoComplete={create ? 'new-password' : 'current-password'}
          required
          minLength={create ? MIN_PASSWORD : undefined}
          className={`col-span-2 row-start-2 ${fieldClass(desk)}`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={busy}
          aria-invalid={failure === 'wrong' || failure === 'weak' || undefined}
          aria-describedby={failure && !onEmail ? 'acct-err' : undefined}
        />
        {create ? (
          <span className="num col-start-2 row-start-1 mr-1 text-footnote text-label2">{MIN_PASSWORD}+ characters</span>
        ) : (
          // The tap area fills the gap between the two fields.
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setFailure(null);
              setPassword('');
              setForgot(true);
            }}
            className="press relative col-start-2 row-start-1 mr-1 text-footnote font-semibold text-tint-text after:absolute after:-inset-x-2 after:-top-4 after:-bottom-1.5"
          >
            Forgot password?
          </button>
        )}
      </div>
      {!onEmail && err}
      <Button type="submit" flat size={desk ? 'desk' : 'md'} disabled={busy || !email || !password} aria-busy={busy} className={`w-full ${desk ? 'mt-6' : 'mt-5'}`}>
        {busy && <CircleNotch size={18} weight="bold" className="animate-spin motion-reduce:animate-none" aria-hidden />}
        {create ? (busy ? 'Creating account' : 'Create account') : busy ? 'Signing in' : 'Sign in'}
      </Button>
      {create && <p className="mt-3 px-1 text-center text-footnote text-label2">{deviceOwned() ? 'The new account starts fresh. Practice already here stays out of it.' : 'Your practice on this device moves into the new account.'}</p>}
    </form>
  );
}
