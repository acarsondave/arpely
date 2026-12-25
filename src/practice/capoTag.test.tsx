// @vitest-environment happy-dom
import { act } from 'react';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { setCapo } from '../app/utilities';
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
});
afterEach(() => {
  view.unmount();
  vi.unstubAllGlobals();
});

it.each(['desktop', 'upright', 'sideways'] as const)('names the capo once on a %s window, and says nothing without one', async (name) => {
  windowed(name);
  view = mount(<Top title="Scales" capo />);
  expect(view.el.textContent).not.toContain('Capo');
  await act(() => setCapo(2));
  expect(capos()).toEqual(['Capo 2']);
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
  view = mount(<EarQuiz task={task} kind="nextchord" coached={false} standing={START} onStanding={noop} known={null} byEar={byEar} capo={2} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  expect(capos()).toHaveLength(times);
});
