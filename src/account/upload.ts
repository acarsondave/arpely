/* The transactions account sync writes and re-reads with, and what became of the ones that got no answer. */
import type { CollectionReference, Firestore, Transaction } from 'firebase/firestore';
import { validRecord, type SyncedStore } from './practiceFile';

/** The document holding when each pref was last changed. */
export const EDITED = 'prefs:edited';
export const isPref = (id: string) => id.startsWith('prefs:');

export type RemoteDoc = { store: SyncedStore; key: string; value: string };
export type Change = { id: string; doc: RemoteDoc | null };

/** The record in an account document, or undefined if it's broken (an older client, a hand edit). */
export function recordIn(doc: RemoteDoc): unknown {
  try {
    const value: unknown = JSON.parse(doc.value);
    return validRecord(doc.store, doc.key, value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/** A transaction with no answer by now is given up on. Firestore itself would hold on for over a minute. */
const STALL_MS = 20_000;
/** Each one given up on in a row doubles the wait up to this, so a big upload on a slow link still gets through. */
const STALL_MAX_MS = 80_000;

/** `remote` is the base: what the account holds, as this device last matched it (id → JSON). */
export function uploads(f: typeof import('firebase/firestore'), fs: Firestore, records: CollectionReference, remote: Map<string, string>) {
  /** Uploaded, or merged by an upload, since launch. The listener can still be behind these, so a change
      to one is read again before it lands. */
  const sent = new Set<string>();
  /** What failed uploads were writing (null a delete), oldest first. Any of them may have landed with its answer
      lost, so the account holding one is our own write, not another device's change. */
  const unsure = new Map<string, (string | null)[]>();

  let patience = STALL_MS;
  /** Runs a transaction, or rejects when it stalls. One given up on writes nothing from then on, unless its
      commit was already on the way. */
  async function transact<T>(run: (tx: Transaction) => Promise<T>): Promise<T> {
    let late: ReturnType<typeof setTimeout> | undefined;
    let over = false;
    const live = () => {
      if (over) throw new Error('Account sync: given up on');
    };
    try {
      const result = await Promise.race([
        f.runTransaction(fs, async (tx) => {
          live();
          const result = await run(tx);
          live();
          return result;
        }),
        new Promise<never>((_, reject) => (late = setTimeout(() => {
          patience = Math.min(patience * 2, STALL_MAX_MS);
          reject(new Error('Account sync: no answer'));
        }, patience))),
      ]);
      patience = STALL_MS;
      return result;
    } finally {
      over = true;
      clearTimeout(late);
    }
  }

  /**
   * Writes these records to the account, except those another device changed since this one last matched
   * them, which it returns as the account holds them. Prefs share their edit times, so one changed there
   * returns them all. A transaction needs the server, so nothing is left queued to land later over newer
   * practice.
   */
  async function write(part: [string, RemoteDoc | null][]): Promise<Change[]> {
    const moved = await transact(async (tx) => {
      const held = await Promise.all(part.map(([id]) => tx.get(f.doc(records, id))));
      const all = part.map(([id, doc], i) => {
        const theirs = (held[i]?.data() as RemoteDoc | undefined) ?? null;
        const value = theirs?.value ?? null;
        const matches = value === (remote.get(id) ?? null) || value === (doc?.value ?? null) || unsure.get(id)?.includes(value);
        // A broken copy can't be merged: the record here replaces it.
        const broken = theirs !== null && recordIn(theirs) === undefined;
        return { id, doc, theirs, broken, moved: !matches && !broken };
      });
      const prefsMoved = all.some((r) => r.moved && isPref(r.id));
      const moved: Change[] = [];
      for (const r of all) {
        if (r.moved || (prefsMoved && isPref(r.id) && !r.broken)) moved.push({ id: r.id, doc: r.theirs });
        else if (r.doc) tx.set(f.doc(records, r.id), { ...r.doc, at: f.serverTimestamp() });
        else tx.delete(f.doc(records, r.id));
      }
      return moved;
    }).catch((err: unknown) => {
      for (const [id, doc] of part) {
        const value = doc?.value ?? null;
        const tried = unsure.get(id) ?? [];
        if (tried.length === 0 || tried.at(-1) !== value) unsure.set(id, [...tried, value]);
      }
      throw err;
    });
    for (const [id] of part) if (!moved.some((m) => m.id === id)) unsure.delete(id);
    return moved;
  }

  /** Counts a failed upload the account turns out to hold as matched. One tried after it may still land. */
  function landed(docs: Change[]) {
    for (const { id, doc } of docs) {
      const value = doc?.value ?? null;
      const tried = unsure.get(id);
      if (!tried) continue;
      const at = tried.indexOf(value);
      if (at < 0) {
        // Another device wrote since, so none of ours can land any more.
        if (value !== (remote.get(id) ?? null)) unsure.delete(id);
        continue;
      }
      if (value === null) remote.delete(id);
      else remote.set(id, value);
      if (at + 1 < tried.length) unsure.set(id, tried.slice(at + 1));
      else unsure.delete(id);
    }
  }

  /** These documents as the account holds them now, where the listener's copy may be older than an upload from here. */
  async function current(docs: Change[]): Promise<Change[]> {
    const late = docs.filter(({ id, doc }) => sent.has(id) && (remote.get(id) ?? null) !== (doc?.value ?? null)).map(({ id }) => id);
    const now = new Map<string, RemoteDoc | null>();
    for (let i = 0; i < late.length; i += 100) {
      const part = late.slice(i, i + 100);
      const held = await transact((tx) => Promise.all(part.map((id) => tx.get(f.doc(records, id)))));
      part.forEach((id, k) => now.set(id, (held[k]?.data() as RemoteDoc | undefined) ?? null));
    }
    return docs.map((c) => (now.has(c.id) ? { id: c.id, doc: now.get(c.id) ?? null } : c));
  }

  return { write, current, landed, sent, unsure };
}
