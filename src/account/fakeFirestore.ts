/* A fake Firestore for the sync tests: one collection held in `server`, snapshots sent by the test, writes
   applied on commit. Tests mock 'firebase/firestore' with this module. */
type Doc = { store: string; key: string; value: string };
export const server = new Map<string, Doc>();
export const committed: string[][] = [];
export const fake = {
  emit: null as ((snap: unknown) => void) | null,
  /** Ends the listener with an error. */
  fail: null as ((err: Error) => void) | null,
  /** Set to hold the next commit in flight until the test resolves it. */
  gate: null as Promise<void> | null,
  /** Set to lose the next commit's answer: it lands, then rejects with this. */
  lose: null as Error | null,
  /** Ids the account's rules refuse: one of them refuses everything written with it. */
  refuses: null as RegExp | null,
};

export const collection = () => ({});
export const doc = (_: unknown, id: string) => ({ id });
export const serverTimestamp = () => 0;
export const runTransaction = async <T>(_: unknown, run: (tx: unknown) => Promise<T>): Promise<T> => {
  const gate = fake.gate;
  fake.gate = null;
  await gate;
  const ops: [string, Doc | null][] = [];
  const result = await run({
    get: async (ref: { id: string }) => ({ data: () => server.get(ref.id) }),
    set: (ref: { id: string }, d: Doc & { at: number }) => ops.push([ref.id, { store: d.store, key: d.key, value: d.value }]),
    delete: (ref: { id: string }) => ops.push([ref.id, null]),
  });
  if (ops.some(([id, d]) => d && fake.refuses?.test(id))) throw Object.assign(new Error('permission-denied'), { code: 'permission-denied' });
  if (ops.length > 0) committed.push(ops.map(([id, d]) => (d ? `set ${id}` : `delete ${id}`)));
  for (const [id, d] of ops) {
    if (d) server.set(id, d);
    else server.delete(id);
  }
  const lost = fake.lose;
  fake.lose = null;
  if (lost) throw lost;
  return result;
};
export const onSnapshot = (_ref: unknown, _opts: unknown, next: (snap: unknown) => void, fail: (err: Error) => void) => {
  fake.emit = next;
  fake.fail = fail;
  return () => (fake.emit = null);
};

/** What the server sends a fresh listener: every document, from the server. */
export const full = () => ({
  metadata: { fromCache: false },
  docs: [...server].map(([id, d]) => ({ id, data: () => d })),
  docChanges: () => [],
});
/** A live change from the server, as the listener sees it after the first snapshot. */
export const change = (id: string, d: Doc, pending = false) => ({
  metadata: { fromCache: false },
  docs: [],
  docChanges: () => [{ type: 'modified', doc: { id, data: () => d, metadata: { hasPendingWrites: pending } } }],
});
export const day = (date: string, marks: string[]) => ({ date, marks: Object.fromEntries(marks.map((t) => [t, { at: 1, score: 5 }])) });
export const put = (id: string, value: unknown) => {
  const [store, key] = id.split(':') as [string, string];
  server.set(id, { store, key, value: JSON.stringify(value) });
};
