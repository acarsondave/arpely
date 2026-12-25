/* The settings list's parts: the section ids, a grouped card and its rows. */
import type { ReactNode } from 'react';
import { APP_PATHS } from '../app/paths';
import { navigate } from '../app/router';
import { CaretRight } from '../ui/icons';

export const SECTIONS = [
  { id: 'account', title: 'Account' },
  { id: 'general', title: 'General' },
  { id: 'reminder', title: 'Reminder' },
  { id: 'capo', title: 'Capo' },
  { id: 'patterns', title: 'Strum patterns' },
  { id: 'mic', title: 'Microphone' },
  { id: 'video', title: 'Practice video' },
] as const;
export type SectionId = (typeof SECTIONS)[number]['id'];

/** The section in the query; on a phone no section is the root list, on desktop it is General. */
export const sectionOf = (search: string): SectionId | null => {
  const s = new URLSearchParams(search).get('section');
  return SECTIONS.find((x) => x.id === s)?.id ?? null;
};
export const hrefOf = (id: SectionId) => (id === 'general' ? APP_PATHS.settings : `${APP_PATHS.settings}?section=${id}`);
export const titleOf = (id: SectionId) => SECTIONS.find((x) => x.id === id)?.title ?? 'Settings';

export const Group = ({ children, label, className = '' }: { children: ReactNode; label?: string; className?: string }) => (
  <div role={label ? 'group' : undefined} aria-label={label} className={`overflow-hidden rounded-card bg-cell card-edge [&>*+*]:shadow-[0_-.5px_0_var(--sep)] ${className}`}>
    {children}
  </div>
);

/** One settings row. With `to` it is a button that pushes a section, with `onClick` a plain action; `after` holds a switch or a mark.
 *  `accessory` (an InfoTip) follows the title; a button can't hold another, so the row's button then covers the row from beside it.
 *  Its name is then the icon and title only (or `label`): put any value the name needs in `label`. */
export function Row({ icon, title, value, after, to, onClick, label, accessory }: { icon: ReactNode; title: ReactNode; value?: ReactNode; after?: ReactNode; to?: SectionId; onClick?: () => void; label?: string; accessory?: ReactNode }) {
  const tail = (
    <>
      {value != null && <span className="num max-w-[45%] shrink-0 truncate text-right text-subhead text-label2">{value}</span>}
      {after}
      {to && <CaretRight size={16} weight="bold" className="-me-1 shrink-0 text-label3-graphic" aria-hidden />}
    </>
  );
  const inner = (
    <>
      {icon}
      <span className="min-w-0 flex-1 py-2.5 text-left text-body leading-snug">{title}</span>
      {tail}
    </>
  );
  const cls = 'flex min-h-13 w-full items-center gap-3 px-4';
  const act = to ? () => navigate(hrefOf(to)) : onClick;
  if (accessory) {
    return (
      <div className={`row-split relative ${cls}`}>
        <button type="button" onClick={act} disabled={!act} aria-label={label} className="row-act flex min-w-0 items-center gap-3 text-left">
          {icon}
          <span className="min-w-0 py-2.5 text-body leading-snug">{title}</span>
        </button>
        <span className="relative -ms-2 flex">{accessory}</span>
        <span className="flex-1" />
        {tail}
      </div>
    );
  }
  return act ? (
    <button type="button" onClick={act} aria-label={label} className={`press hover-fill ${cls}`}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

/** A failed save or read, said where it happened; `quiet` is a neutral status (a file downloaded), not an error. */
export const Note = ({ children, quiet = false }: { children: ReactNode; quiet?: boolean }) =>
  quiet ? (
    // Always mounted, so screen readers hear the text arrive in an existing status region.
    <p role="status" className={children ? 'mt-3 px-1 text-footnote text-label2' : 'sr-only'}>
      {children}
    </p>
  ) : children ? (
    <p role="alert" className="mt-3 px-1 text-footnote text-bad">
      {children}
    </p>
  ) : null;
