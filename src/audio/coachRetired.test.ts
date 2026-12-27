import { expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import type { Manifest } from './coachFiles';
import { current } from './coachRetired';

const lines = { intro_ear: [0, 1, 2, 3, 4, 5].map((t) => [t, 900] as [number, number]), again: [[0, 500] as [number, number]] };

it('leaves out the ear intros recorded for the old quiz, and nothing of a newer voice', () => {
  expect(current('v2.8ff97213', { lines }).lines).toEqual({ ...lines, intro_ear: [[1, 900], [2, 900]] });
  expect(current('v2.00000000', { lines }).lines).toEqual(lines);
});

it('leaves every shipped voice an ear intro to say', () => {
  const dirs = readdirSync('public/coach', { withFileTypes: true }).filter((d) => d.isDirectory());
  expect(dirs.length).toBeGreaterThan(0);
  for (const { name } of dirs) {
    const shipped = JSON.parse(readFileSync(`public/coach/${name}/manifest.json`, 'utf8')) as Manifest;
    expect(current(name, shipped).lines.intro_ear?.length).toBeGreaterThan(0);
  }
});
