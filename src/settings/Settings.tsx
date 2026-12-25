/* Settings. Phone: a grouped list whose rows push a
   section page. Desktop: the S6 two-pane split, section list | detail, with the list in a fixed sidebar. The
   section rides in the query (?section=capo), so reload, Back and a shared link all land on it. */
import { Fragment, useEffect, type ReactNode } from 'react';
import { useInputState } from '../audio/browser';
import { schedulePref } from '../app/camera';
import { micShort } from '../app/mic';
import { APP_PATHS } from '../app/paths';
import { reminderLabel, useReminder } from '../app/reminder';
import { backOr, cameFrom, navigate, useSearch } from '../app/router';
import { useShortcuts } from '../app/shortcuts';
import { useCapo } from '../app/utilities';
import { library, useLibrary } from '../store/library';
import { ArrowsDownUp, Bell, CaretLeft, GearSix, Hash, Microphone, VideoCamera } from '../ui/icons';
import { InfoTip } from '../ui/InfoTip';
import { useDesktop } from '../ui/media';
import { ReadingWidth } from '../ui/panes';
import { Tile } from '../ui/Tile';
import { Account } from './Account';
import { LegalRow } from './Legal';
import { AccountCard, AccountSideRow } from './AccountCard';
import { Capo, CAPO_TIP, capoLabel } from './Capo';
import { AppearanceRow, CoachVoiceRow, InstallGroup } from './general';
import { MatchingRow } from './MatchingRow';
import { useSavedPatterns } from '../app/strumPatterns';
import { NewPatternButton, patternCount, Patterns } from './Patterns';
import { Mic } from './Mic';
import { Reminder } from './Reminder';
import { Group, hrefOf, Row, SECTIONS, sectionOf, titleOf, type SectionId } from './rows';
import { filmLabel, Video } from './Video';

/* ------------------------------------------------------------------ phone root */
/** Phone root list: the inline toggles, then a row per section. */

function RootList() {
  const reminder = useReminder();
  const capo = useCapo();
  const mic = useInputState();
  const { film } = useLibrary();
  const { mode } = schedulePref.use();
  const saved = useSavedPatterns();
  return (
    <div className="space-y-6">
      <AccountCard onOpen={() => navigate(hrefOf('account'))} />
      <Group label="Practice">
        <Row to="reminder" icon={<Tile hue="practice"><Bell size={19} weight="fill" /></Tile>} title="Reminder" value={reminderLabel(reminder)} />
        <CoachVoiceRow />
        <MatchingRow />
      </Group>
      <Group label="Your guitar">
        <Row to="capo" icon={<Tile hue="guitar"><Hash size={19} weight="bold" /></Tile>} title="Capo" value={capoLabel(capo)} />
        <Row to="patterns" icon={<Tile hue="guitar"><ArrowsDownUp size={19} weight="bold" /></Tile>} title="Strum patterns" value={patternCount(saved)} />
      </Group>
      <Group label="Audio">
        <Row to="mic" icon={<Tile hue="audio"><Microphone size={19} weight="fill" /></Tile>} title="Microphone" value={micShort(mic)} />
        <Row to="video" icon={<Tile hue="rec"><VideoCamera size={19} weight="fill" /></Tile>} title="Practice video" value={filmLabel(film, mode)} />
      </Group>
      <Group label="Appearance">
        <AppearanceRow />
      </Group>
      <InstallGroup />
      <LegalRow />
    </div>
  );
}

/** Desktop General: the phone root's inline rows; the sections have their own entries in the list. */
const General = () => (
  <div className="space-y-6">
    <Group label="Practice">
      <CoachVoiceRow />
      <MatchingRow />
    </Group>
    <Group label="Appearance">
      <AppearanceRow />
    </Group>
    <InstallGroup />
    <LegalRow />
  </div>
);
/* ------------------------------------------------------------------ sections */

function Body({ id }: { id: SectionId }) {
  if (id === 'reminder') return <Reminder />;
  if (id === 'capo') return <Capo />;
  if (id === 'mic') return <Mic />;
  if (id === 'video') return <Video />;
  if (id === 'patterns') return <Patterns />;
  if (id === 'account') return <Account />;
  return <General />;
}

/** The ⓘ a section title carries, if any. */
const tipOf = (id: SectionId) => (id === 'capo' ? <InfoTip text={CAPO_TIP} /> : null);
/** The section title's action, if any. */
const actionOf = (id: SectionId) => (id === 'patterns' ? <NewPatternButton /> : null);

/** Phone root: the grouped list inside the shell, under its "Settings" large title. */
const SettingsPhone = RootList;

/** Phone: a pushed section owns the screen (no tab bar), with Back to the list and a large title. Children
    never shrink: a section taller than the screen scrolls, where flex would squash its clipped cards to nothing. */
function SettingsSection({ id }: { id: SectionId }) {
  // Setup's sign-in form goes back to setup, as its Back says.
  const setup = cameFrom('setup');
  return (
    <div className="flex h-full flex-col overflow-y-auto *:shrink-0 overscroll-contain bg-canvas px-4 pt-[env(safe-area-inset-top)] pb-[max(env(safe-area-inset-bottom),--spacing(6))] text-label">
      <div className="flex h-13 shrink-0 items-center justify-between">
        <button type="button" onClick={() => (setup ? backOr('setup') : navigate(APP_PATHS.settings))} className="press -ms-2 flex h-11 items-center gap-0.5 pe-2 text-body text-tint-text">
          <CaretLeft size={22} weight="bold" aria-hidden />
          {setup ? 'Back' : 'Settings'}
        </button>
        {actionOf(id)}
      </div>
      <h1 className="mb-5 flex items-center gap-1 text-large leading-tight font-bold tracking-tight">
        {titleOf(id)}
        {tipOf(id)}
      </h1>
      <Body id={id} />
    </div>
  );
}

/** Desktop: the split view. Phone: the list, or the pushed section. */
function SettingsRoot() {
  const desk = useDesktop();
  const id = sectionOf(useSearch());
  // A reload or link straight into Settings reads the library here: no other screen has, and until it is read
  // the film switch and its row say Off.
  useEffect(() => {
    void library.load();
  }, []);
  if (desk) return <SettingsDesk />;
  return id && id !== 'general' ? <SettingsSection id={id} /> : <SettingsPhone />;
}

/** The route's page: a pushed phone section owns the screen; the root sits in the shell under "Settings". */
export const settingsPage = (search: string) => {
  const id = sectionOf(search);
  return { full: true, bare: !!id && id !== 'general', body: <SettingsRoot /> };
};

/* ------------------------------------------------------------------ desktop */
const SIDE_ICON: Record<SectionId, ReactNode> = {
  general: <Tile hue="account" size={28}><GearSix size={18} weight="fill" /></Tile>,
  reminder: <Tile hue="practice" size={28}><Bell size={18} weight="fill" /></Tile>,
  capo: <Tile hue="guitar" size={28}><Hash size={18} weight="bold" /></Tile>,
  patterns: <Tile hue="guitar" size={28}><ArrowsDownUp size={18} weight="bold" /></Tile>,
  mic: <Tile hue="audio" size={28}><Microphone size={18} weight="fill" /></Tile>,
  video: <Tile hue="rec" size={28}><VideoCamera size={18} weight="fill" /></Tile>,
  account: null,
};

function SectionList({ active }: { active: SectionId }) {
  const reminder = useReminder();
  const capo = useCapo();
  const mic = useInputState();
  const { film } = useLibrary();
  const { mode } = schedulePref.use();
  const saved = useSavedPatterns();
  const value: Partial<Record<SectionId, string>> = { reminder: reminderLabel(reminder), capo: capoLabel(capo), patterns: patternCount(saved), mic: micShort(mic), video: filmLabel(film, mode) };
  const at = SECTIONS.findIndex((x) => x.id === active);
  const step = (by: number) => {
    const next = SECTIONS[at + by];
    if (next) navigate(hrefOf(next.id), { replace: true });
  };
  useShortcuts({ ArrowDown: () => step(1), ArrowUp: () => step(-1) });
  return (
    <div className="flex flex-col px-3 pt-5 pb-3">
      <h1 className="flex h-11 items-center px-2.5 text-title1 font-bold tracking-tight">Settings</h1>
      <nav aria-label="Settings sections" className="mt-3 flex flex-col gap-0.5">
        {/* Account heads the list, in its own row (as macOS System Settings does). */}
        <AccountSideRow on={active === 'account'} onOpen={() => navigate(hrefOf('account'), { replace: true })} />
        {SECTIONS.filter((s) => s.id !== 'account').map((s, i) => {
          const on = s.id === active;
          return (
            <Fragment key={s.id}>
              {/* Its own element: as a border on the rounded row, the hairline curved at both ends. */}
              {i === 1 && <div aria-hidden className="mt-2 mb-2.5 border-t border-sep/70" />}
              <button
                type="button"
                aria-current={on ? 'page' : undefined}
                onClick={() => !on && navigate(hrefOf(s.id), { replace: true })}
                className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left ${on ? 'is-selected' : 'hover-fill'}`}
              >
                {SIDE_ICON[s.id]}
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-body leading-tight ${on ? 'font-semibold' : ''}`}>{s.title}</span>
                  {value[s.id] && <span className="num mt-0.5 block truncate text-footnote leading-tight text-label2">{value[s.id]}</span>}
                </span>
              </button>
            </Fragment>
          );
        })}
      </nav>
    </div>
  );
}

/** Desktop: section list | detail. The detail is top-aligned and capped at form width. */
function SettingsDesk() {
  const id = sectionOf(useSearch()) ?? 'general';
  const title = titleOf(id);
  return (
    <div className="flex min-h-full">
      <aside aria-label="Settings sections" className="sticky top-0 h-dvh w-(--settings-aside) shrink-0 overflow-y-auto border-e border-sep">
        <SectionList active={id} />
      </aside>
      <div className="min-w-0 flex-1 px-(--settings-pad) pt-5 pb-12">
        <ReadingWidth size={id === 'patterns' || id === 'mic' || id === 'video' || id === 'account' ? 'wide' : 'form'} align="start">
          {/* The page's one h1 is "Settings" in the list; the detail's title is its h2. */}
          <div className="flex min-h-11 items-center justify-between gap-4">
            <h2 className="flex items-center gap-1 pl-1 text-title1 font-bold tracking-tight">
              {title}
              {tipOf(id)}
            </h2>
            {actionOf(id)}
          </div>
          <div className="mt-5">
            <Body id={id} />
          </div>
        </ReadingWidth>
      </div>
    </div>
  );
}
