import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { precacheOf } from './precache';

let dir = '';
afterEach(() => rm(dir, { recursive: true, force: true }));

async function build(files: Record<string, string>) {
  dir = await mkdtemp(join(tmpdir(), 'precache-'));
  for (const [path, body] of Object.entries(files)) {
    await mkdir(join(dir, path, '..'), { recursive: true });
    await writeFile(join(dir, path), body);
  }
  return dir;
}

const BUILD = {
  'app/index.html': '<html>',
  'app/manifest.webmanifest': '{}',
  'assets/app-a1.js': 'app',
  'assets/capture.worklet-b2.js': 'worklet',
  'assets/note-c3.webm': 'note',
  'app/icon-192.png': 'icon',
  'sw.js': 'sw',
  _headers: '',
};

describe('service worker precache', () => {
  it('lists every served file with its size, leaves out the worker itself, and holds sounds and art for the background fill', async () => {
    const { files } = await precacheOf(await build(BUILD));
    expect(files).toEqual([
      ['/app/icon-192.png', 4, 0],
      ['/app/index.html', 6, 0],
      ['/app/manifest.webmanifest', 2, 0],
      ['/assets/app-a1.js', 3, 0],
      ['/assets/capture.worklet-b2.js', 7, 0],
      ['/assets/note-c3.webm', 4, 1],
    ]);
  });

  it('gets a new version when any precached byte changes, and only then', async () => {
    const before = (await precacheOf(await build(BUILD))).version;
    expect((await precacheOf(await build({ ...BUILD, 'sw.js': 'other worker' }))).version).toBe(before);
    expect((await precacheOf(await build({ ...BUILD, 'assets/app-a1.js': 'changed' }))).version).not.toBe(before);
  });

  it('fails the build when the mic worklet is missing', async () => {
    const withoutWorklet = Object.fromEntries(Object.entries(BUILD).filter(([path]) => !path.includes('worklet')));
    await expect(precacheOf(await build(withoutWorklet))).rejects.toThrow(/worklet/);
  });
});
