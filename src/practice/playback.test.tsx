// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import type { Task } from '../store/model';
import { PlayBack } from './PlayBack';
import { fingering } from '../drills/playbackQuiz';
import { noteName, stringName } from '../drills/finderQuiz';

// The drill's ears and voice, driven by the test: the phrase it deals, the note it says the app played last, and a note "heard" with its cents.
const ear = vi.hoisted(() => ({ phrase: [] as readonly number[], after: undefined as number | undefined, next: undefined as number | undefined, hear: undefined as ((midi: number, cents: number) => void) | undefined }));
vi.mock('../audio/notes', () => ({
  showFixturePhrase: (p: readonly number[]) => void (ear.phrase = p),
  useHeardNotes: (listening: boolean, onNote: (midi: number, cents: number) => void, { after, next }: { after?: number; next?: number } = {}) => void ([ear.after, ear.next, ear.hear] = [after, next, listening ? onNote : undefined]),
}));
vi.mock('../audio/tones', () => ({ TONE_SEC: 1, warmNotes: () => undefined, playNotes: () => Promise.resolve({ stop: () => undefined }) }));
vi.mock('../audio/drillRecord', () => {
  const record = { start: () => undefined, log: undefined };
  return { useDrillRecord: () => record };
});
vi.mock('../ui/media', () => ({ BP: {}, useMedia: () => false, useDesktop: () => true, motionTiming: () => ({ duration: 0, easing: 'linear' }), useReducedMotion: () => true }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: () => undefined }));
// The count's web component needs a real browser to animate; the test only reads the screen reader line.
vi.mock('@number-flow/react', () => ({ default: ({ value }: { value: number }) => <span>{value}</span> }));

const task: Task = { id: 'p', title: 'Play it back', drill: 'playback', seconds: 600, note: '' } as Task;
const noop = () => undefined;
let view: ReturnType<typeof mount>;
let kept: { at: number; pips: number }[];

const sr = () => view.el.querySelector('[role="status"]')?.textContent ?? '';
const button = (name: string) => [...view.el.querySelectorAll('button')].find((b) => b.textContent === name || b.getAttribute('aria-label') === name);
const press = (name: string) => {
  const b = button(name);
  if (!b) throw new Error(`no ${name} button`);
  act(() => b.click());
};
const hear = (midi: number, cents = 0) => act(() => (ear.after === ear.phrase.at(-1) ? ear.hear?.(midi, cents) : undefined));
/** Lets the phrase play out, so it's the player's turn. */
const yourTurn = async () => {
  await act(async () => void (await Promise.resolve(), vi.advanceTimersByTime(5000)));
  expect(sr()).toMatch(/^Your turn/);
  // The app's last note is handed over with the one due after it only where the player starts on it: never on a two-note level.
  const [first, second, third] = ear.phrase;
  expect([ear.after, ear.next]).toEqual([ear.phrase.at(-1), ear.phrase.length === 3 && first === third ? second : undefined]);
};
const start = async (at: number) => {
  kept = [];
  view = mount(<PlayBack task={task} coached={false} standing={{ at, pips: 0 }} onStanding={(s) => kept.push(s)} onSettle={noop} onNext={noop} onSkipNext={noop} onEnd={noop} />);
  await yourTurn();
};
// Level 4 (index 3): three notes, none given, octave matters. A semitone off the first note, on the side the
// second isn't: the phrase is random, and E-F or B-C dealt 7% of the time, making "+1" the right next note.
const wrong = () => {
  const [a, b] = ear.phrase as [number, number];
  return a + 1 === b ? a - 1 : a + 1;
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
});

describe('Play it back, on screen', () => {
  it('does not count a phrase got after a miss, Show me and Replay as clean', async () => {
    await start(3);
    hear(wrong());
    press('Show me');
    expect(sr()).toBe(`Level 4. ${ear.phrase.map(noteName).join(', ')}.`);
    press('Replay');
    await yourTurn();
    for (const m of ear.phrase) hear(m);
    expect(sr()).toBe('All 3. 0 clean.');
  });

  it('has no Replay while "Got it" holds, and names an off string with it', async () => {
    await start(3);
    const [a, b, c] = ear.phrase as [number, number, number];
    hear(a);
    hear(b, -26);
    hear(c);
    expect(button('Replay')?.getAttribute('aria-disabled')).toBe('true');
    const string = stringName((fingering(ear.phrase)[1] as { s: number }).s);
    expect(sr()).toBe(`All 3. The ${string} string is 26 cents flat.`);
    expect(view.el.textContent).toContain(`Got it · ${string} string 26¢ flat`);
  });

  it('forgets an off note from a missed try, and never names one played an octave away', async () => {
    await start(3);
    hear(ear.phrase[0] as number, 30);
    hear(wrong());
    for (const m of ear.phrase) hear(m);
    expect(sr()).toBe('All 3. 0 clean.');
    view.unmount();
    // Level 1 gives the first note and takes any octave: the last note an octave up, 30 cents flat, is credited, but it wasn't played on the string shown.
    await start(0);
    const [, last] = ear.phrase as [number, number];
    hear(last + 12, -30);
    expect(sr()).toBe('All 2. 1 clean.');
  });

  it('counts a phrase’s misses once, and an easing off keeps the phrase on its level', async () => {
    await start(3);
    hear(wrong());
    hear(wrong());
    expect(kept).toEqual([]);
    // Next phrase: a second miss in a row eases off, but the phrase on screen keeps its three notes.
    press('Next');
    await yourTurn();
    const dealt = ear.phrase;
    hear(wrong());
    expect(kept).toEqual([{ at: 2, pips: 0 }]);
    press('Replay');
    await yourTurn();
    expect(ear.phrase).toBe(dealt);
    for (const m of dealt) hear(m);
    expect(sr()).toBe('All 3. 0 clean.');
  });
});
