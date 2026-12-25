import { expect, it } from 'vitest';
import { ChordHearer } from './chordHearer';
import { plucked } from './pluckTone.fixture';
import { RATE } from './strumTone.fixture';

const BLOCK = 1024;
const CANDIDATES = ['E', 'A', 'D', 'G', 'C', 'Em', 'Am', 'Dm'];
const SEEDS = [11, 12, 13, 14, 15, 16];

/** What the first strike of each plucked take of `grip` counts as, with `name` first among the candidates. */
const credited = (name: string, grip: number[]) =>
  SEEDS.map((seed) => {
    const h = new ChordHearer([name, ...CANDIDATES.filter((c) => c !== name)]);
    const audio = plucked(grip, 1, {}, 1.6, seed);
    for (let i = 0; i < audio.length; i += BLOCK) for (const x of h.hear(audio.subarray(i, i + BLOCK), RATE)) if (x.source === 'strike') return x.chord ?? null;
    return 'unheard';
  });

// One string two semitones off makes another chord. Cadd9, Am7, Em7 and G6 still slip through on other takes.
// Frets low E to high e, -1 muted.
it.each([
  ['Cadd9', 'C', [-1, 3, 2, 0, 3, 0], [-1, 3, 2, 0, 1, 0]],
  ['Dm7', 'Dm', [-1, -1, 0, 2, 1, 1], [-1, -1, 0, 2, 3, 1]],
])('does not count these takes of %s as %s, and still counts the right one', (_, name, wrong, right) => {
  expect(credited(name, wrong)).not.toContain(name);
  expect(credited(name, right)).toEqual(SEEDS.map(() => name));
}, 30_000);

// The high e on a foreign note above the chord. The old engine passed Em(add9) as Em on all six takes and A6 as A on five; one of each still slips through.
it.each([
  ['Em(add9)', 'Em', [0, 2, 2, 0, 0, 2]],
  ['A6', 'A', [-1, 0, 2, 2, 2, 2]],
])('counts at most one of these takes of %s as %s', (_, name, wrong) => {
  const heard = credited(name, wrong);
  expect(heard).not.toContain('unheard');
  expect(heard.filter((c) => c === name).length).toBeLessThanOrEqual(1);
}, 30_000);
