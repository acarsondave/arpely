import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, buttonClass } from '../ui/Button';
import { ErrLine } from '../ui/ErrLine';
import { AnyAi, Captions } from '../ui/aiIcons';
import { ArrowRight, ArrowSquareOut, CircleNotch, Lock } from '../ui/icons';
import { Field } from '../ui/parts';
import { radioKeys } from '../ui/radioKeys';
import { aiChoices, chooseAi } from './actions';
import { AI, BETA, choiceOf, type Pick } from './ais';
import { OPEN_HELPER } from './device';
import { askNow, useHelper } from './helper';
import { HelperSaid, NoHelper } from './link';
import { Still } from './Thumb';

/**
 * Which AI reads the lessons. `onDone` once it is ready to, or once the rest happens in the list.
 * Its button goes in the dialog's `foot`, in view however far the choices scroll.
 */
export function ChooseAi({ onDone, foot }: { onDone: () => void; foot: HTMLElement | null }) {
  const { said, reach } = useHelper();
  const [offered, setOffered] = useState<Awaited<ReturnType<typeof aiChoices>> | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [stage, setStage] = useState<'choose' | 'sending' | 'signing-in'>('choose');
  const keyBox = useRef<HTMLDivElement>(null);
  const needsKey = pick === 'gemini' || pick === 'key';
  const ai = said?.state.ai;

  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => void (open.current = false);
  }, []);
  const closed = reach === 'absent';
  // Again when a helper that was closed is back.
  useEffect(() => {
    if (offered || closed) return;
    let here = true;
    aiChoices().then(
      (c) => here && (setOffered(c), setError('')),
      (err: unknown) => {
        console.error('Imports: the helper did not say which AIs it can use', err);
        if (here) setError('The helper did not answer. Close this and open it again.');
      },
    );
    return () => void (here = false);
  }, [offered, closed]);
  // The box opens under the choices, below the fold.
  useEffect(() => {
    if (needsKey) keyBox.current?.scrollIntoView({ block: 'end' });
  }, [needsKey, pick]);
  useEffect(() => {
    if (stage === 'signing-in' && ai?.choice === 'chatgpt' && ai.state === 'ready') onDone();
  }, [stage, ai, onDone]);

  const go = async () => {
    if (!pick || stage === 'sending') return;
    setError('');
    setStage('sending');
    try {
      const now = await chooseAi(choiceOf(pick, key.trim()), needsKey ? key.trim() : undefined);
      if (now.state === 'signin') {
        // What the helper said before may be that ChatGPT was ready, from the last time. Twice: a round may be under way.
        await askNow();
        await askNow();
        return setStage('signing-in');
      }
      // Closed meanwhile: they are somewhere else by now, and closing is what `onDone` does.
      if (open.current) onDone();
    } catch (err) {
      if (!(err instanceof HelperSaid || err instanceof NoHelper)) throw err;
      setStage('choose');
      setError(err instanceof HelperSaid && err.code === 'key' ? 'That key was not accepted. Copy it again.' : 'The helper did not answer. Try again.');
    }
  };

  // The button that was pressed goes away or is turned off meanwhile, and the keyboard's place with it.
  const signing = useRef<HTMLParagraphElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const before = useRef(stage);
  /** "Open helper" was pressed. It goes away once the helper is there. */
  const opening = useRef(false);
  useEffect(() => {
    const opened = opening.current && !closed && !!offered;
    if (before.current === stage && !opened) return;
    before.current = stage;
    if (opened) opening.current = false;
    if (stage === 'sending' || document.activeElement !== document.body) return;
    const radio = (which: string) => choices.current?.querySelector<HTMLElement>(`[role=radio]${which}`);
    (signing.current ?? keyBox.current?.querySelector('input') ?? radio('[aria-checked=true]') ?? radio(''))?.focus();
  }, [stage, closed, offered]);
  const openHelper = () => {
    opening.current = true;
    location.href = OPEN_HELPER;
  };

  // Beside the button, so it is in view however far the choices scroll.
  const trouble =
    closed ? (
      <ErrLine tone="warn" className="mb-3" action={<Button size="desk" kind="plain" className="shrink-0" onClick={openHelper}>Open helper</Button>}>The helper is not running.</ErrLine>
    ) : (
      error && <ErrLine className="mb-3">{error}</ErrLine>
    );
  // It takes room from the choices, and must not cover the key being typed.
  const inTheWay = !!trouble;
  useEffect(() => {
    const at = document.activeElement;
    if (inTheWay && keyBox.current?.contains(at)) at?.scrollIntoView({ block: 'nearest' });
  }, [inTheWay]);
  if (stage === 'signing-in') {
    return (
      <>
        <p ref={signing} tabIndex={-1} role="status" className="mt-2 flex min-h-11 items-center gap-2.5 text-subhead font-medium">
          <CircleNotch size={18} weight="bold" className="shrink-0 animate-spin text-tint motion-reduce:animate-none" aria-hidden />
          Sign in in the window that opened
        </p>
        {foot &&
          createPortal(
            <>
              {trouble}
              <Button kind="tonal" className="w-full" onClick={() => setStage('choose')}>Choose another</Button>
            </>,
            foot,
          )}
      </>
    );
  }
  const shown = AI.filter((a) => offered?.some((o) => a.needs.includes(o.choice)));
  const isNew = (a: (typeof AI)[number]) => !offered?.some((o) => o.tested && a.needs.includes(o.choice));
  const allNew = shown.length > 0 && shown.every(isNew);
  const chosen = AI.find((a) => a.id === pick);
  const To = chosen?.icon ?? AnyAi;
  return (
    <>
      <div className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-label2" aria-hidden>
          <Still />
          <Captions size={26} />
          <ArrowRight size={18} weight="bold" className="text-tint" />
          <span className={`grid size-11 place-items-center rounded-icon ${chosen ? 'bg-cell2 text-label' : 'border-2 border-dashed border-label3-graphic'}`}><To size={26} /></span>
        </span>
          {allNew && <span className={BETA}>AI reading is in beta</span>}
        </div>
        <p className="mt-2 text-subhead leading-snug">Your AI gets the lesson’s words and pictures, never the video.</p>
      </div>
      <div ref={choices} role="radiogroup" aria-label="Your AI" onKeyDown={radioKeys(2)} className="grid auto-rows-fr grid-cols-2 gap-2">
        {shown.map((a, i) => (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={pick === a.id}
            tabIndex={pick === a.id || (!pick && i === 0) ? 0 : -1}
            onClick={() => (setPick(a.id), setKey(''), setError(''))}
            className={`press flex min-h-24 flex-col items-start rounded-card p-3.5 text-left ${pick === a.id ? 'bg-tint-bg shadow-[inset_0_0_0_2px_var(--tint)]' : 'bg-(--sheet-cell) shadow-[inset_0_0_0_1px_var(--sep)]'}`}
          >
            <span className="mb-2 flex w-full items-center justify-between">
              <a.icon size={24} aria-hidden />
              {!allNew && isNew(a) && <span className={BETA}>Beta</span>}
            </span>
            <span className="text-callout leading-tight font-semibold">{a.name}</span>
            <span className={`text-footnote leading-snug ${a.cost === 'Free' ? 'font-semibold text-ok' : 'text-label2'}`}>{a.cost}</span>
          </button>
        ))}
      </div>
      {chosen?.then && <p role="status" className="mt-3 px-1 text-footnote text-label2">{chosen.then}</p>}
      {needsKey && (
        <div ref={keyBox} className="mt-3 scroll-mb-6">
          {pick === 'gemini' && (
            <a className={`${buttonClass(key ? 'tonal' : 'primary', false, 'desk', true)} mb-3`} href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
              Get a free key from Google
              <ArrowSquareOut size={16} aria-hidden />
            </a>
          )}
          <Field label={pick === 'gemini' ? 'Then paste it here' : 'Your key'} tip={<Lock size={14} aria-label="Stays on this computer" />}>
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => (setKey(e.target.value), setError(''))}
              onKeyDown={(e) => e.key === 'Enter' && key.trim() && void go()}
              aria-label="AI key"
              placeholder={pick === 'gemini' ? '' : 'Paste it here'}
              className="h-12 w-full scroll-my-3 rounded-card bg-cell px-4 text-body text-label shadow-[inset_0_0_0_1px_var(--sep)] placeholder:text-label3"
            />
          </Field>
        </div>
      )}
      {foot &&
        createPortal(
          <>
            {trouble}
            <Button className="w-full" disabled={!pick || stage === 'sending' || (needsKey && !key.trim())} onClick={() => void go()}>
              {stage === 'sending' ? 'One moment' : pick === 'chatgpt' ? 'Sign in to ChatGPT' : pick === 'claude' ? 'Connect Claude' : 'Start importing'}
            </Button>
          </>,
          foot,
        )}
    </>
  );
}
