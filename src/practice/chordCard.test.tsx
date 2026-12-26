import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import type { ChordDrillView } from '../audio/chordDrill';
import type { Task } from '../store/model';
import { ChordDrill } from './Chords';

const drill = vi.hoisted(() => ({ view: null as ChordDrillView | null }));
vi.mock('../audio/chordDrill', () => ({ useChordDrill: () => drill.view }));
vi.mock('../audio/browser', () => ({ useInputState: () => ({ status: 'live' }), useInputLevel: () => null }));
vi.mock('../audio/drillRecord', () => ({ useDrillRecord: () => undefined }));
vi.mock('../ui/media', () => ({ BP: {}, useMedia: () => false, useDesktop: () => false, useFullNav: () => false, useDeskStep: () => 0, useShortPhone: () => false, useLowPhone: () => false, motionTiming: () => ({ duration: 0, easing: 'linear' }) }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: () => undefined }));
vi.mock('../ui/InfoTip', () => ({ InfoTip: () => null }));
vi.mock('../app/matching', () => ({ matching: { use: () => 'standard' } }));
vi.mock('../app/utilities', () => ({ useCapo: () => 0 }));
vi.mock('../app/guitarPitch', async (orig) => ({ ...(await orig<typeof import('../app/guitarPitch')>()), useGuitarPitch: () => ({ up: 0, refHz: 440 }) }));
vi.mock('../app/GuitarTag', () => ({ GuitarTag: () => null }));

const noop = () => undefined;
const CHANGES: Task = { id: 'c', title: 'Chord changes', drill: 'changes', seconds: 60, note: '', chords: ['G', 'C'] };

const ROTATION: Task = { ...CHANGES, id: 'r', drill: 'rotation', chords: ['D', 'A', 'E'] };

/** The two shapes on the card, big one first, while the drill waits for the chord at `next`. As in chordDrill, `shown` is the chord just heard while its verdict holds. */
function cardAt(task: Task, next: number, fx: ChordDrillView['fx']) {
  drill.view = { grades: ['clean'], count: 1, shown: task.chords?.at(fx === 'heard' ? next - 1 : next) ?? '', next, fx, beat: 2, log: [], quiet: false, stalled: false, quietMs: 0 };
  const html = renderToStaticMarkup(<ChordDrill task={task} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  return [...html.matchAll(/aria-label="(\w+) chord:/g)].map((m) => m[1]);
}

// The letter says C while the change is confirmed, so the big shape must be C too, not the G that comes next.
it('keeps the big shape on the chord just heard, then moves on', () => {
  expect(cardAt(CHANGES, 0, 'heard')).toEqual(['C', 'G']);
  expect(cardAt(CHANGES, 0, 'listening')).toEqual(['G', 'C']);
  expect(cardAt(ROTATION, 2, 'heard')).toEqual(['A', 'E']);
  expect(cardAt(ROTATION, 2, 'listening')).toEqual(['E', 'D']);
});
