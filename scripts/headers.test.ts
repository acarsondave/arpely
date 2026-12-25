import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIRECT, headersFile, withHeaders } from '../src/worker/headers.ts';

describe('folders served without the Worker', () => {
  const rules = headersFile().trim().split('\n\n').map((r) => r.split('\n').map((l) => l.trim()));

  it('are the ones wrangler.jsonc leaves out', () => {
    const patterns = /"run_worker_first": (\[.*\])/.exec(readFileSync('wrangler.jsonc', 'utf8'))?.[1] ?? '[]';
    expect(JSON.parse(patterns)).toEqual(['/*', ...DIRECT.map((p) => `!${p}`)]);
  });

  it('get the same headers as the Worker sends', () => {
    const sent = [...withHeaders(new Response(null), 'preview.example').headers].map(([k, v]) => `${k}: ${v}`);
    for (const path of DIRECT) {
      const rule = rules.find(([p]) => p === path)?.map((l) => l.replace(/^[\w-]+:/, (k) => k.toLowerCase()));
      expect(rule).toEqual(expect.arrayContaining(sent));
    }
  });

  it('never cache a missing file for long: the rules cover 404s too', () => {
    expect(headersFile()).not.toMatch(/cache-control/i);
  });

  it('are open to search on arpely.com only', () => {
    expect(rules.at(-1)).toEqual(['https://arpely.com/*', '! X-Robots-Tag']);
  });
});
