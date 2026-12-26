// @vitest-environment happy-dom
import { act } from 'react';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { setCapo } from '../app/utilities';
import { tuningNamed } from '../audio/tunings';
import { chooseTuning } from '../app/tunerPrefs';
import { SCALE_START } from '../drills/scales';
import { START } from '../drills/chordQuiz';
import type { Task } from '../store/model';
import { EarQuiz } from './EarQuiz';
import { Top } from './frame';
import { Scales } from './Scales';

// No stylesheet here, so the motion tokens have no values.
vi.mock('../ui/media', async (orig) => ({ ...(await orig<typeof import('../ui/media')>()), motionTiming: () => ({ duration: 0, easing: 'linear' }) }));
vi.mock('../audio/notes', () => ({ useHeardNotes: () => undefined }));
vi.mock('../audio/heardChord', () => ({ useHeardChord: () => undefined }));
vi.mock('../audio/tones', () => ({ CHORD_SEC: 1, CHORD_GAP_SEC: 0.5, warmNotes: () => undefined, playChords: () => Promise.resolve({ stop: () => undefined }) }));

const film = vi.hoisted(() => ({ rec: null as { seconds: number; saving: boolean; stop: () => Promise<void> } | null }));
vi.mock('./film', async (orig) => ({ ...(await orig<typeof import('./film')>()), useRec: () => film.rec }));

const WINDOWS = { desktop: [1280, 800], upright: [390, 844], sideways: [844, 390] } as const;
/** Answers the app's media queries as a window of this size would. */
const windowed = (name: keyof typeof WINDOWS) => {
  const [w, h] = WINDOWS[name];
  const fits = (part: string): boolean => {
    const px = Number(/(\d+)px/.exec(part)?.[1]);
    if (part.includes('orientation')) return part.includes('landscape') === w > h;
    if (part.includes('min-width')) return w >= px;
    if (part.includes('max-height')) return h <= px;
    return part.includes('width <') && w < px;
  };
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.split(' and ').every(fits), addEventListener: () => undefined, removeEventListener: () => undefined }));
};
const noop = () => undefined;
const task = { id: 't', title: 'Practice', drill: 'scales', seconds: 60, note: '' } as Task;
let view: ReturnType<typeof mount>;
const capos = () => [...view.el.querySelectorAll('[aria-label="Capo on fret 2"]')].map((x) => x.textContent);

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  await setCapo(0);
  chooseTuning(tuningNamed('Standard'));
});
afterEach(() => {
  view.unmount();
  film.rec = null;
  vi.unstubAllGlobals();
});

it.each(['desktop', 'upright', 'sideways'] as const)('names the capo once on a %s window, and says nothing without one', async (name) => {
  windowed(name);
  view = mount(<Top title="Scales" capo />);
  expect(view.el.textContent).not.toContain('Capo');
  await act(() => setCapo(2));
  expect(capos()).toEqual(['Capo 2']);
});

it.each([
  ['Half step down', 0, 'Half step down', 'Half step down'],
  ['Half step down', 2, 'Half step down · Capo 2', 'Half step down, capo on fret 2'],
  ['Drop D', 0, 'Standard tuning', 'Standard tuning'],
])('with the tuner on %s and the capo on %i, says %s', async (tuning, capo, shown, said) => {
  windowed('upright');
  await setCapo(capo);
  chooseTuning(tuningNamed(tuning));
  view = mount(<Top title="Scales" capo />);
  expect(view.el.querySelector(`[aria-label="${said}"]`)?.textContent).toBe(shown);
});

it.each(['desktop', 'upright', 'sideways'] as const)('names the tuning once on a %s window, filming or not', (name) => {
  windowed(name);
  chooseTuning(tuningNamed('Half step down'));
  for (const rec of [null, { seconds: 3, saving: false, stop: () => Promise.resolve() }]) {
    film.rec = rec;
    view?.unmount();
    view = mount(<Top title="Scales" capo end={{ label: 'End', onClick: noop }} />);
    expect(view.el.querySelectorAll('[aria-label="Half step down"]')).toHaveLength(1);
  }
});

it('names it in a drill that judges notes', async () => {
  windowed('upright');
  await setCapo(2);
  view = mount(<Scales task={task} cfg={SCALE_START} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  expect(capos()).toEqual(['Capo 2']);
});

it.each([
  ['on the guitar', true, 1],
  ['with a tap', false, 0],
] as const)('next-chord quiz answered %s', async (_how, byEar, times) => {
  windowed('upright');
  await setCapo(2);
  view = mount(<EarQuiz task={task} kind="nextchord" coached={false} standing={START} onStanding={noop} known={null} byEar={byEar} pitch={{ up: 2, refHz: 440 }} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  expect(capos()).toHaveLength(times);
});
