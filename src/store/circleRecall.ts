import { asRecall, type Memory, type Recall } from '../drills/recall';
import { appDb } from './prefs';

/* What the player remembers of the note circle, one app record the account carries (recall.ts mergeRecall joins two devices'). */

export const readCircle = async (): Promise<Recall> => asRecall(await (await appDb()).get('meta', 'circle'));

/** Keeps one answer over what is stored now, so two tabs never write over each other's. */
export async function keepCircle(id: string, memory: Memory): Promise<void> {
  await (await appDb()).update(['meta'], async (r) => ({ ops: [{ store: 'meta', key: 'circle', value: { ...asRecall(await r.get('meta', 'circle')), [id]: memory } }], result: undefined }));
}
