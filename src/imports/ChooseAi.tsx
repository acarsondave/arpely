import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, buttonClass } from '../ui/Button';
import { ErrLine } from '../ui/ErrLine';
import { ArrowSquareOut, CircleNotch } from '../ui/icons';
import { Field } from '../ui/parts';
import { radioKeys } from '../ui/radioKeys';
import { aiChoices, chooseAi } from './actions';
import { OPEN_HELPER } from './device';
import { askNow, useHelper } from './helper';
import type { AiChoice } from './helperTypes';
import { HelperSaid, NoHelper } from './link';

type Pick = 'chatgpt' | 'claude' | 'key' | 'gemini';
const AI: readonly { id: Pick; name: string; note: string; needs: readonly AiChoice[] }[] = [
  { id: 'chatgpt', name: 'I have ChatGPT', note: 'A paid plan. Imports count towards its limits, with nothing extra to pay.', needs: ['chatgpt'] },
  { id: 'claude', name: 'I have Claude', note: 'A paid plan and Claude’s desktop app. You tell Claude when to read, once per batch.', needs: ['claude'] },
  { id: 'key', name: 'I have an API key', note: 'From OpenAI or Anthropic. You pay them for each lesson.', needs: ['openai-key', 'anthropic-key'] },
  { id: 'gemini', name: 'I have none of these', note: 'Google’s Gemini is free. It takes a minute, and Google may use what is sent to improve its products.', needs: ['gemini'] },
];
/** Anthropic's keys say whose they are, so nobody has to. */
const choiceOf = (pick: Pick, key: string): AiChoice => (pick !== 'key' ? pick : key.startsWith('sk-ant-') ? 'anthropic-key' : 'openai-key');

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
      setError(err instanceof HelperSaid && err.code === 'key' ? 'That key was not accepted. Copy it again, all of it.' : 'The helper did not answer. Try again.');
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
          Sign in to ChatGPT in the window that opened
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
  return (
    <>
      <p className="mt-1 mb-3 text-subhead leading-snug text-label2">It gets the words spoken, the text on screen and small pictures, never the video.{allNew && ' This is new, so it may have rough edges.'}</p>
      <div ref={choices} role="radiogroup" aria-label="Which AI do you have" onKeyDown={radioKeys(1)} className="grid gap-2">
        {shown.map((a, i) => (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={pick === a.id}
            tabIndex={pick === a.id || (!pick && i === 0) ? 0 : -1}
            onClick={() => (setPick(a.id), setKey(''), setError(''))}
            className={`press min-h-14 rounded-card bg-cell2 px-4 py-2.5 text-left ${pick === a.id ? 'shadow-[inset_0_0_0_2px_var(--tint)]' : ''}`}
          >
            <span className="block text-callout font-semibold">{a.name}</span>
            <span className="block text-footnote leading-snug text-label2">
              {a.note}
              {!allNew && isNew(a) && ' New here, so it may have rough edges.'}
            </span>
          </button>
        ))}
      </div>
      {needsKey && (
        <div ref={keyBox} className="mt-3.5 scroll-mb-6">
          {pick === 'gemini' && (
            <>
              <ol className="mb-3 list-decimal pl-5 text-subhead leading-relaxed">
                <li>Open Google AI Studio and sign in with Google.</li>
                <li>Press Create API key, then copy it.</li>
                <li>Come back and paste it here.</li>
              </ol>
              <a className={`${buttonClass('tonal', false, 'desk')} mb-4`} href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                Get my free key
                <ArrowSquareOut size={16} aria-hidden />
              </a>
            </>
          )}
          <Field label={pick === 'gemini' ? 'Your free Google key' : 'Your key'}>
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => (setKey(e.target.value), setError(''))}
              onKeyDown={(e) => e.key === 'Enter' && key.trim() && void go()}
              aria-label="AI key"
              placeholder="Paste it here"
              className="h-12 w-full scroll-my-3 rounded-card bg-cell2 px-4 text-body text-label placeholder:text-label3"
            />
          </Field>
          <p className="mt-1.5 px-1 text-footnote text-label2">It stays in the helper on this computer.</p>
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
