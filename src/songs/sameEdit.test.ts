import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { songById } from '../plan/songs';
import { appDb } from '../store/prefs';
import { editable } from './mine';
import { sameEdit } from './sameEdit';
import { NewerEdit, saveSong } from './saveSong';

const song = (title: string, updatedAt: number) => {
  const original = songById('stand-by-me');
  if (!original) throw new Error('no such song');
  return { ...editable(original), id: 'my-1', title, updatedAt };
};
const mine = song('Mine', 5);
/** One edit as the server hands it back: the same fields in another order, inside its sections too. */
const reordered = JSON.parse(JSON.stringify(mine), (_key, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v)) as typeof mine;

it('tells two edits with the same time apart, but not one edit whose fields come back in another order', () => {
  expect(JSON.stringify(reordered)).not.toBe(JSON.stringify(mine));
  expect(sameEdit(mine, reordered)).toBe(true);
  expect(sameEdit(mine, song('Theirs', 5))).toBe(false);
  expect(sameEdit(mine, song('Mine', 6))).toBe(false);
});

it('won’t save over a different edit with the same time, and saves over its own', async () => {
  const db = await appDb();
  await db.put('songs', 'my-1', song('Theirs', 5));
  await expect(saveSong(song('Late', 10), mine)).rejects.toBeInstanceOf(NewerEdit);
  await db.put('songs', 'my-1', reordered);
  await saveSong(song('Late', 10), mine);
  expect(await db.get('songs', 'my-1')).toMatchObject({ title: 'Late' });
});
