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
const TRAINER: Task = { id: 't', title: 'G Chord Perfect', drill: 'trainer', seconds: 120, note: '', chords: ['G', 'D'] };

/** The live trainer, asking for G, holding a close strum's tip. */
function trainerWith(tip: ChordDrillView['tip']) {
  drill.view = { grades: [], count: 2, shown: 'G', next: 0, fx: 'listening', beat: 2, log: [], quiet: false, stalled: false, quietMs: 0, tip };
  return renderToStaticMarkup(<ChordDrill task={TRAINER} coached={false} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
}

/** How many string marks it draws for a tip about `chord`. */
const flagsWith = (chord: string) => trainerWith({ kind: 'almost', fix: 'check', strings: ['high E'], at: [5], chord }).match(/class="chord-flag"/g)?.length ?? 0;

// A tip left over from another shape must not mark a string on the card it isn't about.
it('marks the tip string only while the tip is about the shape on the card', () => {
  expect(flagsWith('G')).toBe(1);
  expect(flagsWith('D')).toBe(0);
});

it.each([
  [['low E', 'A'], [0, 1], 'mute low E and A<', 'Mute the low E and A strings.'],
  [['A', 'D'], [1, 2], 'mute A and D strings<', 'Mute the A and D strings.'],
  [['A'], [1], 'mute A string<', 'Mute the A string.'],
])('names every string to mute: %j', (strings, at, short, spoken) => {
  const html = trainerWith({ kind: 'almost', fix: 'mute', strings, at, chord: 'G' });
  expect(html).toContain(short);
  expect(html).toContain(spoken);
  expect(html.match(/class="chord-flag"/g)).toHaveLength(at.length);
});
