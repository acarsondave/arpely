// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { UserRiff } from '../store/db';
import type { TempoPrefs } from '../store/tempoPrefs';
import { RiffDrill } from './Drill';
import type { Live } from './model';
import type { Summary } from './session';

/** The drill on its real clock: the test moves the context time and plays the notes. */
const drill = vi.hoisted(() => ({ t: 10, heardTo: Infinity, hear: undefined as ((midi: number, cents: number, at: number) => void) | undefined }));
vi.mock('../audio/browser', () => ({
  audioInput: { subscribe: () => () => undefined, micInfo: () => null, clock: { now: () => drill.t, latency: () => 0, click: () => undefined, drum: () => () => undefined } },
  useInputState: () => ({ status: 'live' }),
  useInputLevel: () => 0,
  useMicLease: () => ({ start: () => undefined }),
}));
const pair = vi.hoisted(() => ({ isNew: false, worn: true }));
vi.mock('../audio/headphonePair', () => ({ useNewPair: () => pair.isNew, useOnHeadphones: () => pair.worn, roundTrip: () => 0, wayToEar: () => 0 }));
vi.mock('../app/HeadphoneSheet', () => ({ HeadphoneSheet: ({ onClose }: { onClose: () => void }) => <button onClick={() => ((pair.isNew = false), onClose())}>Measured</button> }));
vi.mock('../audio/notes', () => ({ useHeardNotes: (on: boolean, onNote: NonNullable<typeof drill.hear>) => { drill.hear = on ? onNote : undefined; return () => drill.heardTo; } }));
const prefs = vi.hoisted(() => ({ metronome: undefined as TempoPrefs['metronome'] | undefined }));
vi.mock('../store/prefs', async (real) => ({
  ...(await real<object>()),
  getPref: (k: string) => Promise.resolve(k === 'metronome' ? prefs.metronome : undefined),
  setPref: (_: string, v: TempoPrefs['metronome']) => Promise.resolve(void (prefs.metronome = v)),
}));
const saves = vi.hoisted((): (number | undefined)[] => []);
vi.mock('./mine', () => ({ saveRiff: (r: UserRiff) => Promise.resolve(void saves.push(r.clean)) }));
vi.mock('./tab', () => ({ Fretboard: () => null, TabStaff: ({ live }: { live: Live }) => <output>{Object.values(live).map((m) => m?.st).join(' ')}</output> }));
vi.mock('./Result', () => ({ RiffResult: ({ sum }: { sum: Summary }) => <output>{`${sum.cleanPct}% clean, spread ${sum.spread}`}</output> }));

// At speed 60 a slot is a second.
const riff: UserRiff = { id: 'r', name: 'Two notes', bpm: 100, slots: 4, bar: 4, beat: 2, notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 1, t: 2 }], speed: 60, updatedAt: 0 };
let view: ReturnType<typeof mount>;
const shown = () => view.el.querySelector('output')?.textContent;
const edge = () => view.el.querySelector('.fx-card')?.getAttribute('data-fx');
const press = (name: string) => {
  const button = [...view.el.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === name || b.textContent?.startsWith(name));
  if (!button) throw new Error(`No button ${name}`);
  act(() => button.click());
};
const key = (k: string) => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: k })));
/** Presses what sends the playhead back to the start: the time of the first slot, 0.12 s and a count-in of four two-slot clicks on. */
const begin = (name: string, countSec = 8) => {
  press(name);
  return drill.t + 0.12 + countSec;
};
const until = (t: number) => {
  while (drill.t < t - 1e-9) {
    drill.t += 0.025;
    act(() => void vi.advanceTimersByTime(25));
  }
};
/** A note played at `at`, named 0.1 s later. */
const play = (midi: number, at: number, named = at + 0.1) => {
  until(named);
  act(() => drill.hear?.(midi, 0, at));
};

beforeEach(() => {
  vi.useFakeTimers();
  drill.heardTo = Infinity;
  prefs.metronome = undefined;
});
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
});

it('times a note from when it was played, not from when it was named', () => {
  view = mount(<RiffDrill riff={riff} />);
  const first = begin('Start');
  // Played in the count-in, named after it.
  play(64, first - 0.8, first + 0.1);
  expect(shown()).toBe('now');
  // Both 0.1 s late, though one took longer to name.
  play(64, first + 0.1, first + 0.3);
  expect(shown()).toBe('heard now');
  play(65, first + 2.1, first + 2.7);
  press('End');
  expect(shown()).toBe('100% clean, spread 0');
});

it('gives a note to the step it was played on, though the playhead is past that step when it is named', () => {
  view = mount(<RiffDrill riff={{ ...riff, speed: 100 }} />);
  const slot = 0.6, first = begin('Start', 8 * slot);
  // The first step is over at 0.75 of a slot, but a note played before that can still be on its way.
  play(64, first + 0.7 * slot, first + 0.65);
  expect(shown()).toBe('heard now');
  // Nobody plays the second: 0.2 s after it is over, at the next quarter slot, it is missed and the pass ends.
  until(first + 3.2 * slot);
  expect(shown()).toBe('heard now');
  until(first + 3.3 * slot);
  expect(shown()).toBe('now');
});

it('still takes a slow note 0.8 of a slot late', () => {
  view = mount(<RiffDrill riff={riff} />);
  play(64, begin('Start') + 0.8);
  expect(shown()).toBe('heard now');
});

it.each([['Metronome', 8], ['Count-in', 0]] as const)('marks slips and missed steps after %s is switched in mid-drill', (name, countSec) => {
  view = mount(<RiffDrill riff={riff} />);
  let first = begin('Start');
  play(66, first);
  play(64, first + 0.3);
  play(65, first + 2);
  until(first + 5.2);
  first = begin(name, countSec);
  play(66, first);
  expect(shown()).toBe('wrong');
  until(first + 1.1);
  expect(shown()).toBe('wrong now');
});

it('starts the pass over on Resume, as the playhead does', () => {
  // The same pitch twice: the first one after Resume is not the paused step's.
  view = mount(<RiffDrill riff={{ ...riff, notes: [{ s: 0, f: 0, t: 0 }, { s: 0, f: 0, t: 2 }] }} />);
  play(64, begin('Start'));
  expect(shown()).toBe('heard now');
  press('Pause');
  const first = begin('Resume');
  play(64, first);
  expect(shown()).toBe('heard now');
  // Nobody plays the second.
  until(first + 3.1);
  expect(shown()).toBe('now');
});

it('starts Again with nothing marked, whatever lap the clock was on', () => {
  view = mount(<RiffDrill riff={riff} />);
  until(begin('Start') + 9);
  // Switched off, so the clock starts over two passes in and Again has no count-in.
  until(begin('Count-in', 0) + 0.5);
  const first = begin('Again', 0);
  until(first);
  expect(shown()).toBe('now');
  play(64, first + 0.1);
  play(65, first + 2.1);
  press('End');
  // Two laps nobody played before it, then this one.
  expect(shown()).toBe('33% clean, spread 0');
});

it('turns the card edge red as soon as a slip is named', () => {
  view = mount(<RiffDrill riff={riff} />);
  const first = begin('Start');
  play(66, first);
  expect(edge()).toBe('wrong');
  play(64, first + 0.3);
  expect(edge()).toBe('wrong');
  play(65, first + 2);
  expect(edge()).toBeNull();
});

it('counts misses and timing from the start of a looped bar, lap after lap', () => {
  view = mount(<RiffDrill riff={{ ...riff, speed: 100, slots: 8, notes: [...riff.notes, { s: 0, f: 3, t: 4 }, { s: 0, f: 5, t: 6 }] }} />);
  key('ArrowRight');
  key('ArrowRight');
  const slot = 0.6, first = begin('Start', 8 * slot);
  play(67, first + 0.1);
  until(first + 3.2 * slot);
  expect(shown()).toBe('heard now');
  until(first + 3.3 * slot);
  expect(shown()).toBe('now');
  play(67, first + 4 * slot + 0.1);
  play(69, first + 6 * slot + 0.3);
  press('End');
  // Three of four notes, 0.1, 0.1 and 0.3 s late: 0.2 s over three notes from the median.
  expect(shown()).toBe('75% clean, spread 67');
});

it('runs on through an earned tempo step: the next pass starts on the next bar line, at the new speed', () => {
  view = mount(<RiffDrill riff={riff} />);
  const first = begin('Start');
  play(64, first);
  play(65, first + 2);
  play(64, first + 4);
  play(65, first + 6);
  expect(view.el.textContent).toContain('Tempo up to 65 percent');
  expect(shown()).toBe('now');
  // Two passes of four slots, a second each; from there a slot is 60 / 65 s.
  const bar = first + 8;
  play(64, bar);
  expect(shown()).toBe('heard now');
  play(65, bar + 2 * (60 / 65));
  press('End');
  expect(shown()).toBe('100% clean, spread 0');
});

it.each([0.6, 0.3])('misses the note a player leaves out of a run of equal ones, also when he plays a little ahead, with slots of %s s', (slot) => {
  view = mount(<RiffDrill riff={{ ...riff, bpm: 60 / slot, speed: 100, notes: [0, 1, 2, 3].map((t) => ({ s: 0, f: 0, t })) }} />);
  const first = begin('Start', 8 * slot);
  play(64, first - 0.1);
  play(64, first + 2 * slot - 0.1);
  expect(shown()).toBe('heard missed heard now');
  play(64, first + 3 * slot - 0.1);
  press('End');
  expect(shown()).toBe('75% clean, spread 0');
});

it('leaves a late note on its own step when the next one asks for the same pitch, 0.2 s before it is due', () => {
  view = mount(<RiffDrill riff={{ ...riff, speed: 100, notes: [0, 1, 2, 3].map((t) => ({ s: 0, f: 0, t })) }} />);
  play(64, begin('Start', 8 * 0.6) + 0.4);
  expect(shown()).toBe('heard now');
});

it.each([['Again', () => press('Again'), 1, 8], ['a tempo step', () => press('Faster'), 60 / 65, 0], ['a loop change', () => key('l'), 1, 8]] as const)('keeps the saved result of a clean pass after %s, and saves the next one', (_name, change, slot, countSec) => {
  saves.length = 0;
  view = mount(<RiffDrill riff={riff} />);
  let first = begin('Start');
  play(64, first + 0.1);
  play(65, first + 2.1);
  until(first + 4.5);
  expect(saves).toEqual([1]);
  change();
  first = drill.t + 0.12 + countSec;
  play(64, first + 0.1);
  expect(saves).toEqual([1]);
  play(65, first + 2 * slot + 0.1);
  expect(saves).toEqual([1, 1]);
});

it('tells a player who isn’t heard, until a note is', () => {
  view = mount(<RiffDrill riff={riff} />);
  const first = begin('Start');
  until(first + 5);
  expect(view.el.textContent).toContain('Play each note as the line reaches it');
  until(first + 6.5);
  expect(view.el.textContent).toContain('Can’t hear your guitar');
  play(64, first + 8);
  expect(view.el.textContent).not.toContain('Can’t hear your guitar');
});

it('doesn’t call a note missed before the sound it was played in has been listened to', () => {
  view = mount(<RiffDrill riff={riff} />);
  const first = begin('Start');
  // A busy page: the playhead is on the second note, but the mic's sound has only been heard up to the first.
  drill.heardTo = first;
  play(64, first, first + 1.6);
  expect(shown()).toBe('heard now');
});

it('says to wait only while there is a count: a speed-up carries straight on', () => {
  view = mount(<RiffDrill riff={riff} />);
  let first = begin('Start');
  expect(view.el.textContent).toContain('Wait for the count');
  for (const lap of [0, 1]) {
    play(64, first + lap * 4);
    play(65, first + lap * 4 + 2);
  }
  first = drill.t;
  while (drill.t < first + 1) {
    until(drill.t + 0.025);
    expect(view.el.textContent).not.toContain('Wait for the count');
  }
});

it('measures new headphones first: nothing runs until then, and the riff starts from its count-in after', () => {
  pair.isNew = true;
  view = mount(<RiffDrill riff={riff} />);
  press('Start');
  until(drill.t + 10);
  expect(drill.hear).toBeUndefined();
  const first = begin('Measured');
  play(64, first);
  expect(shown()).toContain('heard');
});

it('starts on its click, steps on to drums and to silence, and comes back as the riff was left', async () => {
  const keeps = () => [...view.el.querySelectorAll('button[aria-pressed]')].filter((b) => /Metronome|Drums/.test(b.getAttribute('aria-label') ?? '')).map((b) => `${b.getAttribute('aria-label')} ${b.getAttribute('aria-pressed')}`).join();
  const open = async (id: string) => {
    view = mount(<RiffDrill riff={{ ...riff, id }} />);
    await act(async () => undefined);
  };
  for (const then of ['Metronome true', 'Drums true', 'Metronome false', 'Metronome true']) {
    await open('r');
    expect(keeps()).toBe(then);
    key('m');
    await act(async () => undefined);
    view.unmount();
  }
  // An older version of the app reads the riff's own switch: on with drums, as with the click.
  expect(prefs.metronome?.['riff:r']).toBe(true);
  expect(Object.values(prefs.metronome ?? {}).every((v) => typeof v === 'boolean')).toBe(true);
  await open('another');
  expect(keeps()).toBe('Metronome true');
  // Pressed before the saved switch is read, the press stands.
  view.unmount();
  view = mount(<RiffDrill riff={{ ...riff, id: 'another' }} />);
  key('m');
  await act(async () => undefined);
  expect(keeps()).toBe('Drums true');
  // On a speaker the same riff has its click, and no drums to step to.
  view.unmount();
  pair.worn = false;
  await open('another');
  expect(keeps()).toBe('Metronome true');
  key('m');
  expect(keeps()).toBe('Metronome false');
  pair.worn = true;
});
