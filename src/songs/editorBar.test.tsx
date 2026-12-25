// @vitest-environment happy-dom
import { IDBFactory } from 'fake-indexeddb';
import { act, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BarPanel } from './EditorBar';
import type { Sel } from './EditorChart';
import * as ed from './mine';

let root: Root;
let box: HTMLElement;
let draft: ed.Draft;

function Panel() {
  const [d, setD] = useState<ed.Draft>(() => ({ ...ed.newDraft(), sections: [{ label: 'Verse', bars: [{ chord: 'G' }, { chord: 'C' }] }] }));
  const [sel, setSel] = useState<Sel | null>({ si: 0, bi: 0 });
  useEffect(() => {
    draft = d;
  }, [d]);
  return sel && <BarPanel d={d} sel={sel} setSel={setSel} set={setD} desk />;
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  if (!globalThis.indexedDB) vi.stubGlobal('indexedDB', new IDBFactory());
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  await act(async () => root.render(<Panel />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.unstubAllGlobals();
});

const bars = () => draft.sections[0]?.bars;
const radio = (group: string, name: string) => [...box.querySelectorAll<HTMLElement>(`[aria-label="${group}"] [role="radio"]`)].find((r) => r.getAttribute('aria-label')?.startsWith(name));
const click = (el?: HTMLElement) => act(async () => el?.click());
const key = (name: string) => act(async () => void document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })));

it('moves between beats and chords with the arrows, and leaves the bar where it is', async () => {
  radio('Beat', 'Beat 1')?.focus();
  await key('ArrowRight');
  await key('ArrowRight');
  expect(radio('Beat', 'Beat 3')?.getAttribute('aria-checked')).toBe('true');
  radio('Chord on beat 3', 'G')?.focus();
  await key('ArrowLeft');
  expect(bars()).toEqual([{ chord: 'G', then: [{ chord: 'E', at: 2 }] }, { chord: 'C' }]);
});

it('drops a chord set back to the one before it, so it can’t return later', async () => {
  await click(radio('Beat', 'Beat 3'));
  await click(radio('Chord on beat 3', 'D'));
  await click(radio('Chord on beat 3', 'G'));
  await click(radio('Beat', 'Beat 1'));
  await click(radio('Chord on beat 1', 'C'));
  expect(bars()?.[0]).toEqual({ chord: 'C' });
});

it('gives a bar its chords back after trying another time signature, even with other bars opened meanwhile', () => {
  const bar = { chord: 'G' as const, then: [{ chord: 'C' as const, at: 2 }, { chord: 'G' as const, at: 3 }] };
  const d: ed.Draft = { ...ed.newDraft(), sections: [{ label: 'Verse', bars: [bar] }] };
  const inThree = ed.settle(ed.setBeats(d, 3));
  expect(ed.setBeats(inThree, 4).sections[0]?.bars).toEqual([bar]);
  expect(ed.setChord(inThree, 0, 0, 0, 'C').sections[0]?.bars).toEqual([{ chord: 'C' }]);
});
