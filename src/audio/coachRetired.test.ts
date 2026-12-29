import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Manifest } from './coachFiles';
import { current } from './coachRetired';
import coach from './coachVoices.json';

const lines = { intro_ear: [0, 1, 2, 3, 4, 5].map((t) => [t, 900] as [number, number]), again: [[0, 500] as [number, number]] };

it('leaves out the ear intros recorded for the old quiz, and nothing of a newer voice', () => {
  expect(current('v2.8ff97213', { lines }).lines).toEqual({ ...lines, intro_ear: [[1, 900], [2, 900]] });
  expect(current('v2.00000000', { lines }).lines).toEqual(lines);
});

it('knows the last folder of every voice from before the new ear lines, which a phone may still have saved', () => {
  for (const dir of ['v2.8ff97213', 'v8.f2397387', 'v10.796cd0a9', 'v12.c9dd8d5e', 'v13.f8b5f440']) {
    expect(current(dir, { lines }).lines.intro_ear?.map(([take]) => take)).toEqual([1, 2]);
  }
});

it('leaves every shipped voice an ear intro to say', () => {
  const dirs = Object.values(coach.voices).map((v) => v.dir);
  expect(dirs.length).toBeGreaterThan(0);
  for (const name of dirs) {
    const shipped = JSON.parse(readFileSync(`public/coach/${name}/manifest.json`, 'utf8')) as Manifest;
    expect(current(name, shipped).lines.intro_ear?.length).toBeGreaterThan(0);
  }
});
