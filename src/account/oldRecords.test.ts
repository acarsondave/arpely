import { expect, it } from 'vitest';
import { validRecord } from './practiceFile';

it('still accepts what an app with the missed-day nudge wrote', () => {
  expect(validRecord('meta', 'nudgeDismissed', '2026-12-08')).toBe(true);
});
