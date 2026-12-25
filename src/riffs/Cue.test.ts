import { expect, it } from 'vitest';
import type { InputState } from '../audio/input';
import { cueSentence, isQuiet } from './Cue';

const live = { status: 'live', device: 'Mic' } as InputState;
const at = { input: live, running: true, count: { of: 4, at: null }, quiet: false, scored: true, stalled: false as const };

it.each([
  ['before Start', { ...at, running: false }, 'Wait for the count, then play along.'],
  ['before Start with the count-in off', { ...at, running: false, count: { of: 0, at: null } }, 'Play each note as the line reaches it.'],
  ['counting in', { ...at, count: { of: 4, at: 2 } }, 'Wait for the count'],
  ['playing', at, 'Play each note as the line reaches it'],
  ['playing unheard', { ...at, quiet: true }, 'Can’t hear your guitar. Play louder, or move closer to the mic.'],
  ['playing only chords', { ...at, scored: false }, 'Play along. The grey notes aren’t scored.'],
  ['a stopped clock, even in the count', { ...at, count: { of: 4, at: 1 }, stalled: 'first' as const }, 'The sound stopped, so the line can’t move.'],
  ['a refused mic', { ...at, input: { status: 'denied' } as InputState }, 'Microphone access is blocked. Allow it in your browser’s site settings, then try again.'],
])('says what to do %s', (_, state, said) => expect(cueSentence(state)).toBe(said));

it.each([
  ['nothing named for over 6 s of notes', [0, 2, 4, 6], 8, 0, 14, true],
  ['nothing named, over many laps', [0], 8, 0, 80, true],
  ['a note named just now', [0, 2, 4, 6], 8, 13.9, 14, false],
  ['a long stretch of chords', [0, 30], 32, 0.1, 29, false],
  ['one note missed before a long stretch of chords', [0, 2, 30], 32, 0.1, 29, false],
  ['nothing to score', [], 8, 0, 80, false],
])('knows a mic that hears nothing: %s', (_, due, len, namedAt, now, quiet) => expect(isQuiet(due, len, namedAt, now, 0.5)).toBe(quiet));
