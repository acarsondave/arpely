import { Button, buttonClass } from '../ui/Button';
import { InfoTip } from '../ui/InfoTip';
import { pickYouTube, setHold, stopYouTube } from './actions';
import type { signInWords, SignInFix } from './signInWords';

const FIREFOX = 'https://www.mozilla.org/firefox/new/';

function run({ do: what, browser }: SignInFix) {
  if (what === 'use' && browser) return pickYouTube(browser);
  return what === 'stop' ? stopYouTube() : setHold('try-now');
}

/** Lessons wait until YouTube sees someone signed in. The helper finds the browser, so there is one thing to press. */
export function YouTubeSignIn({ words, tell }: { words: NonNullable<ReturnType<typeof signInWords>>; tell: (run: () => Promise<unknown>) => void }) {
  const { title, text, tip, buttons } = words;
  return (
    <section role="status" className="mb-5 rounded-panel bg-cell p-4 card-edge">
      <div className={`mb-1 flex items-center justify-between gap-2 ${tip ? 'min-h-11' : ''}`}>
        <h2 className="text-body font-semibold">{title}</h2>
        {tip && <InfoTip text={tip} />}
      </div>
      <p className="text-pretty text-subhead leading-snug text-label2">{text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {buttons.map((b, i) =>
          b.do === 'get-firefox' ? (
            <a key={b.label} href={FIREFOX} target="_blank" rel="noreferrer" className={buttonClass('primary', false, 'desk')}>{b.label}</a>
          ) : (
            <Button key={b.label} size="desk" kind={i || b.do === 'stop' ? 'line' : 'primary'} onClick={() => tell(() => run(b))}>{b.label}</Button>
          ),
        )}
      </div>
    </section>
  );
}
