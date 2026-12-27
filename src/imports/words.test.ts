import { expect, it } from 'vitest';
import { refusalOf } from './words';

// The helper sends one code for a robot check, a rate limit and a failed lookup, and the first two can last hours.
it('does not promise that YouTube will answer in a moment', () => {
  const { title, note, again } = refusalOf('no-lookup');
  expect(`${title} ${note}`).not.toMatch(/did not answer|moment/);
  expect(note).toContain('The link is kept');
  expect(again).toBe(true);
});
