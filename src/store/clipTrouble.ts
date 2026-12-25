import { StorageError } from './db';

/** Why a filmed clip wasn't kept, as the filming screens say it. */
export function clipTrouble(err: unknown): string {
  if (err instanceof StorageError && err.failure === 'quota') return 'No room left on this device for another clip. Practice was not affected. Delete old footage to make room.';
  // Safari's private windows refuse only video, with this message. Other causes can share it, so nothing here is stated as certain.
  if (err instanceof StorageError && err.cause instanceof DOMException && err.cause.message.includes('Blob')) return 'The video couldn’t be stored. Private windows can’t keep videos, so try a normal one. Practice was not affected.';
  return `${(err instanceof Error ? err.message : String(err)).replace(/\.$/, '')}. Practice was not affected.`;
}
