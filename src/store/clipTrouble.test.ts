import { expect, it } from 'vitest';
import { clipTrouble } from './clipTrouble';
import { StorageError } from './db';

it.each([
  ['quota', new DOMException('Quota exceeded', 'QuotaExceededError'), 'No room left on this device for another clip. Practice was not affected. Delete old footage to make room.'],
  ['failed', new DOMException('Error preparing Blob/File data to be stored in object store', 'UnknownError'), 'The video couldn’t be stored. Private windows can’t keep videos, so try a normal one. Practice was not affected.'],
  ['failed', new DOMException('Disk trouble.', 'UnknownError'), 'Storage failed: Disk trouble. Practice was not affected.'],
] as const)('says what stopped a clip: %s, %s', (failure, cause, text) => {
  expect(clipTrouble(new StorageError(failure, cause))).toBe(text);
});
