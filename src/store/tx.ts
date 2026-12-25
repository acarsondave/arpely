import type { Op } from './db';

/** Why storage failed, in terms the UI can act on. */
export type StorageFailure =
  /** No IndexedDB, or the browser refuses it (private browsing in Firefox and older Safari, disabled storage). */
  | 'unavailable'
  /** Another open tab holds an older version and didn't close it; closing other Arpely tabs fixes it. */
  | 'blocked'
  /** The device is out of space or over the browser's quota for this site. */
  | 'quota'
  /** The saved data is from a newer version of the app (an old tab after an update). Reload fixes it. */
  | 'outdated'
  | 'failed';

export class StorageError extends Error {
  readonly failure: StorageFailure;
  constructor(failure: StorageFailure, cause?: unknown) {
    const detail = cause instanceof Error ? `: ${cause.message}` : '';
    super(`Storage ${failure}${detail}`, { cause });
    this.name = 'StorageError';
    this.failure = failure;
  }
}

export function failureOf(err: unknown): StorageFailure {
  const name = err instanceof DOMException || err instanceof Error ? err.name : '';
  if (name === 'QuotaExceededError') return 'quota';
  if (name === 'VersionError') return 'outdated';
  if (name === 'InvalidStateError' || name === 'SecurityError') return 'unavailable';
  return 'failed';
}

export function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new StorageError(failureOf(req.error), req.error));
  });
}

export function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    // A failed write always ends in an abort, with the cause on tx.error. The 'error' event isn't listened for: it
    // comes first, while tx.error is still null, and the reason would be lost.
    tx.onabort = () => reject(new StorageError(failureOf(tx.error), tx.error));
  });
}

export function apply(tx: IDBTransaction, ops: readonly Op[]) {
  for (const op of ops) {
    const os = tx.objectStore(op.store);
    if (op.value === undefined) os.delete(op.key);
    else os.put(op.value, op.key);
  }
}

/** Drops everything `tx` was writing, after a throw its caller will report. */
export function undo(tx: IDBTransaction, finished: Promise<void>) {
  finished.catch(() => undefined);
  try {
    tx.abort();
  } catch {
    // It already ended, so there's nothing to drop, and the caller's own error is the one worth reporting.
  }
}
