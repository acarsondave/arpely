import type { ReactNode } from 'react';
import type { RouteId } from './router';

export type Page = {
  /** The page's own name, where it isn't the route's. */
  title?: string;
  /** The one-line context under the title; only set when there is something true to say. */
  sub?: ReactNode;
  body: ReactNode;
  /** The page lays out its own desktop header and columns, so the shell adds no title or width. */
  full?: boolean;
  /** On a phone the page owns the whole screen: no title, tab bar or nav row. */
  bare?: boolean;
  /** On desktop the page takes the icon rail and Esc leaves it, like an immersive route. */
  immersive?: boolean;
};

export type PageOf = (search: string) => Page;

const legal = (id: 'privacy' | 'terms' | 'contact') => () => import('../settings/Legal').then((m): PageOf => () => m.legalPage(id));

/** Each screen's code, loaded on its own. In the order the rest are fetched once the first one is up. */
export const PAGES: Record<RouteId, () => Promise<PageOf>> = {
  today: () => import('../today/Today').then(({ Today, TodaySub }) => () => ({ sub: <TodaySub />, full: true, body: <Today /> })),
  practice: () => import('../practice/Practice').then(({ Practice }) => () => ({ full: true, bare: true, body: <Practice /> })),
  room: () => import('../practice/Room').then(({ Room }) => () => ({ full: true, body: <Room /> })),
  songs: () => import('../songs/route').then((m) => m.songsPage),
  progress: () =>
    Promise.all([import('../progress/Progress'), import('../progress/Screen')]).then(([{ ProgressSub }, { Progress }]) => () => ({ sub: <ProgressSub />, full: true, body: <Progress /> })),
  tuner: () => import('../tuner/Tuner').then(({ Tuner, TunerSub }) => () => ({ sub: <TunerSub />, full: true, body: <Tuner /> })),
  drills: () => import('../practice/AnyDrill').then(({ AnyDrill }) => () => ({ full: true, bare: true, body: <AnyDrill /> })),
  settings: () => import('../settings/Settings').then((m) => m.settingsPage),
  technique: () => import('../songs/TechniqueScreen').then(({ TechniqueScreen }) => () => ({ full: true, bare: true, body: <TechniqueScreen /> })),
  footage: () => import('../songs/FootageScreen').then(({ FootageScreen }) => () => ({ full: true, bare: true, body: <FootageScreen /> })),
  privacy: legal('privacy'),
  terms: legal('terms'),
  contact: legal('contact'),
};
