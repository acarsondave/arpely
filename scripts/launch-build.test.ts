import { expect, it } from 'vitest';
import { launchBlocker } from './launch-build.ts';
import { blocksOf } from '../src/settings/legalDate.ts';

const KEYS = Object.fromEntries(['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID'].map((k) => [`VITE_FIREBASE_${k}`, 'x']));

it('stops a launch build without accounts, with a test server, or without the legal date', () => {
  expect(launchBlocker({}, 'January 5, 2027')).toContain('nobody could sign in');
  expect(launchBlocker({ ...KEYS, VITE_AUTH_EMULATOR: 'localhost' }, 'January 5, 2027')).toContain('test server');
  expect(launchBlocker(KEYS, null)).toContain('EFFECTIVE');
  expect(launchBlocker(KEYS, 'January 5, 2027')).toBeNull();
});

it('opens privacy and terms with the date, and leaves contact alone', () => {
  const first = (['privacy', 'terms', 'contact'] as const).map((id) => blocksOf(id, 'January 5, 2027')[0]);
  expect(first.map((b) => b === 'Effective January 5, 2027.')).toEqual([true, true, false]);
});
