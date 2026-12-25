/* Privacy, terms and contact: the approved text (legalText.ts) as a reading page, reached from Settings.
   Phone: a pushed page that owns the screen, like a settings section, with Back to Settings (or to Today for a visitor who landed here). Desktop: a
   reading column beside the nav, which keeps Settings lit. They reuse
   the settings section's header and the app's type scale. */
import { Fragment, useId, type MouseEvent } from 'react';
import { APP_PATHS } from '../app/paths';
import { backOr, cameFrom, navigate } from '../app/router';
import { ArrowSquareOut, CaretLeft, Envelope, EnvelopeX } from '../ui/icons';
import { useDesktop } from '../ui/media';
import { ReadingWidth } from '../ui/panes';
import { Group } from './rows';
import { blocksOf } from './legalDate';
import { LEGAL, PATH_PART, pathParts, runsOf, SUPPORT_EMAIL, type LegalBlock, type LegalId } from './legalText';

function Text({ text }: { text: string }) {
  return runsOf(text).map((r, i) =>
    r.bold ? (
      <strong key={i} className="font-semibold text-label">
        {r.text}
      </strong>
    ) : r.mail ? (
      <a key={i} href={`mailto:${SUPPORT_EMAIL}`} className="font-medium text-tint-text underline decoration-tint-text/40 underline-offset-2">
        {r.text}
      </a>
    ) : r.path ? (
      <Fragment key={i}>
        {pathParts(r.text).map((part, j) => (
          <Fragment key={j}>
            {j > 0 && <wbr />}
            <span className={PATH_PART}>{part}</span>
          </Fragment>
        ))}
      </Fragment>
    ) : (
      <Fragment key={i}>{r.text}</Fragment>
    ),
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === 'string')
    return (
      <p>
        <Text text={block} />
      </p>
    );
  const [items, List, marker] = 'ol' in block ? [block.ol, 'ol' as const, 'list-decimal'] : [block.ul, 'ul' as const, 'list-disc'];
  return (
    <List className={`${marker} space-y-3 ps-6 marker:text-label2`}>
      {items.map((item) => (
        <li key={item} className="ps-1">
          <Text text={item} />
        </li>
      ))}
    </List>
  );
}

const MAIL_ROW = 'press hover-fill flex min-h-13 w-full items-center gap-2 px-4 text-body';

/** Contact's two reasons to write, as full rows: the address in the text is too small a target to be the only way.
 *  Deletion sits in its own group in the destructive colour, as Sign out does in Account. */
const MailActions = () => (
  <>
    <Group className="mt-8">
      <a href={`mailto:${SUPPORT_EMAIL}`} className={`${MAIL_ROW} text-tint-text`}>
        <Envelope size={19} weight="bold" aria-hidden />
        Email support
      </a>
    </Group>
    <Group label="Delete account" className="mt-6">
      <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Delete my account')}`} className={`${MAIL_ROW} text-bad-text`}>
        <EnvelopeX size={19} weight="bold" aria-hidden />
        Ask to delete my account
      </a>
    </Group>
  </>
);

/** Back to Settings when it opened the page; a visitor who landed here (a search result, a shared link) goes to Today,
 *  replacing this entry so the browser's Back still leaves the way they came. */
function Back() {
  const inApp = cameFrom('settings');
  return (
    <button
      type="button"
      onClick={() => backOr('settings')}
      className="press -ms-2 flex h-11 items-center gap-0.5 pe-2 text-body text-tint-text"
    >
      <CaretLeft size={22} weight="bold" aria-hidden />
      {inApp ? 'Settings' : 'Today'}
    </button>
  );
}

function Legal({ id }: { id: LegalId }) {
  const desk = useDesktop();
  const doc = LEGAL[id];
  const body = (
    <>
      <h1 className={`${desk ? 'mt-2 text-title1' : 'text-large'} leading-tight font-bold tracking-tight`}>{doc.title}</h1>
      <div className="mt-6 space-y-4 text-body leading-relaxed wrap-break-word text-label2">
        {blocksOf(id).map((b, i) => <Block key={i} block={b} />)}
      </div>
      {id === 'contact' && <MailActions />}
    </>
  );
  if (desk)
    return (
      <div className="px-(--settings-pad) pt-5 pb-12">
        <ReadingWidth size="text" align="start">
          <Back />
          {body}
        </ReadingWidth>
      </div>
    );
  return (
    <div className="flex h-full flex-col overflow-y-auto *:shrink-0 overscroll-contain bg-canvas px-4 pt-[env(safe-area-inset-top)] pb-[max(env(safe-area-inset-bottom),--spacing(8))] text-label">
      <div className="flex h-13 items-center">
        <Back />
      </div>
      {body}
    </div>
  );
}

/** The route's page: on a phone it owns the screen, as a settings section does. */
export const legalPage = (id: LegalId) => ({ full: true, bare: true, body: <Legal id={id} /> });

/** Opens a legal page from Settings, marking the entry so its Back returns here. A real link, so a new tab still works. */
const openFromSettings = (e: MouseEvent<HTMLAnchorElement>, id: LegalId) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  navigate(APP_PATHS[id], { state: { settings: true } });
};

/** The foot of Settings: one quiet Legal row holding the three pages, and the source; no contact detail sits in Settings itself.
 *  The links take the tint so they read as links beside row values, and wrap under the label at large text sizes. */
export function LegalRow() {
  const label = useId();
  return (
    <Group>
      <nav aria-labelledby={label} className="flex min-h-13 flex-wrap items-center gap-x-0.5 ps-4 pe-1.5">
        <span id={label} className="min-w-0 flex-1 py-2.5 text-body leading-snug">
          Legal
        </span>
        <span className="ms-auto flex flex-wrap justify-end gap-x-0.5">
          {(['privacy', 'terms', 'contact'] as const).map((id) => (
            <a key={id} href={APP_PATHS[id]} onClick={(e) => openFromSettings(e, id)} className="press hover-fill flex min-h-11 items-center rounded-full px-2.5 text-subhead text-tint-text focus-visible:-outline-offset-2!">
              {LEGAL[id].title}
            </a>
          ))}
        </span>
      </nav>
      <a href="https://github.com/acarsondave/arpely" target="_blank" rel="noopener noreferrer" className="press hover-fill flex min-h-13 items-center gap-2 px-4 text-body">
        <span className="min-w-0 flex-1 py-2.5 leading-snug">Open source on GitHub<span className="sr-only">, opens in a new tab</span></span>
        <ArrowSquareOut size={18} weight="bold" className="shrink-0 text-label3-graphic" aria-hidden />
      </a>
    </Group>
  );
}
