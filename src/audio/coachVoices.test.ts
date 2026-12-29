import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import coach from './coachVoices.json';
import { DRILLS } from '../store/model';
import script from '../../scripts/coach/lines.json';

/*
 * Every drill gets its own spoken intro. A new drill without clips would play the timer's line, or
 * nothing, so its intro must be recorded for every published voice before the drill ships.
 */
// Paths from the repo root, where Vitest runs.
const manifestOf = (dir: string) =>
  (JSON.parse(readFileSync(`public/coach/${dir}/manifest.json`, 'utf8')) as { lines: Record<string, unknown[]> }).lines;

describe('coach voices', () => {
  it('ship the default voice', () => {
    expect(coach.voices).toHaveProperty(coach.default);
  });

  for (const [id, v] of Object.entries(coach.voices as Record<string, { dir: string; preview: string }>)) {
    it(`${id} has an intro for every drill and every step of ear training, and its preview line`, () => {
      const lines = manifestOf(v.dir);
      const missing = [...DRILLS.map((d) => `intro_${d.kind === 'none' ? 'timer' : d.kind}`), ...Object.keys(script.lines).filter((k) => k.startsWith('ear_')), 'session_start', 'quick_start', 'last_task'].filter((k) => !lines[k]?.length);
      expect(missing).toEqual([]);
      expect(readFileSync(`public/coach/${v.dir}/${v.preview}.m4a`, 'utf8').length).toBeGreaterThan(0);
    });
  }
});
