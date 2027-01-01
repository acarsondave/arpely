#!/usr/bin/env node
// Prints a diagnostics file's verdicts per drill: what the drill asked for against what the engine named
// it, how each strum was called, and why candidates were refused. `node scripts/diagnostics/summary.mjs <file>`.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const tally = (rows, key, weight = () => 1) => {
  const out = {};
  for (const r of rows) {
    const k = key(r);
    out[k] = (out[k] ?? 0) + weight(r);
  }
  return out;
};
/** A folded strum row stands for n strums. */
const rowsOf = (r) => r.n ?? 1;
const line = (counts) =>
  Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k} ${n}`)
    .join(', ') || 'none';

/** The drills that keep a row per note: the kind of row, and what to count it by. */
const COUNTED = { riff: ['note', 'call'], ear: ['held', 'as'], tuner: ['pitch'], 'tuning-check': ['pitch'], spider: ['played'], scales: [], playback: [], chordtype: [], nextchord: [], finder: [] };

/** The summary as lines of text, so a test can read it without a child process. */
export function summarize(file) {
  if (file?.kind !== 'arpely-diagnostics') throw new Error('Not an Arpely diagnostics file');
  const out = [`build ${file.build.sha} (${file.build.date}), engine ${file.build.engine.slice(0, 12)}, exported ${file.exportedAt}`];
  for (const [i, s] of file.sessions.entries()) {
    out.push('', `session ${i + 1}: ${new Date(s.start).toISOString()}, ${s.drills.length} drill(s)${s.truncated ? `, truncated: ${s.truncated.join(', ')}` : ''}`);
    for (const d of s.drills) {
      const mic = d.mic ? `${d.mic.sampleRate} Hz, ${d.mic.device}` : 'no mic info';
      const what = d.kind in COUNTED ? Object.entries(d.settings ?? {}).map(([k, v]) => `${k} ${v}`).join(', ') : d.kind === 'chords' ? `${d.mode} ${d.targets.join('-')}${d.capo ? ` capo ${d.capo}` : ''}` : d.kind === 'strum-pattern' ? `${d.settings?.pattern ?? 'pattern'} ${d.bpm} bpm` : `${d.bpm} bpm`;
      const secs = d.end ? `${Math.round((d.end - d.start) / 1000)} s` : 'open';
      out.push(`  ${d.kind} ${what}, take ${d.epoch + 1}, ${secs}, ${mic}`);
      if (d.noise?.floorDb?.p50 != null) out.push(`    noise floor p50 ${d.noise.floorDb.p50} dB, p90 ${d.noise.floorDb.p90} dB; input p50 ${d.noise.rmsDb.p50} dB`);
      if (d.kind === 'count-in') {
        out.push(`    ${(d.marks ?? []).map(([at, ...what]) => `${(at / 1000).toFixed(1)} s ${what.join(' ')}`).join(', ')}`);
      } else if (d.kind === 'chords') {
        const total = d.strums.reduce((n, r) => n + rowsOf(r), 0);
        out.push(`    strums ${total}${d.strumsDropped ? ` (+${d.strumsDropped} dropped)` : ''}: ${line(tally(d.strums, (r) => r.call, rowsOf))}`);
        const cross = tally(d.strums.filter((r) => r.src === 'strike' && r.call !== 'unsettled'), (r) => `${r.target} -> ${r.heard ?? 'none'}`, rowsOf);
        out.push(`    asked -> heard (strikes): ${line(cross)}`);
        const refusals = tally(d.strums.flatMap((r) => r.c.filter((c) => c[1] !== 'accept' && c[0] === r.target)), (c) => c[2]);
        out.push(`    target refused because: ${line(refusals)}`);
      } else if (d.kind in COUNTED) {
        const [kind, of] = COUNTED[d.kind];
        const heard = d.events.filter((e) => e.kind === kind);
        out.push(`    ${kind} ${heard.length}${d.eventsDropped ? ` (+${d.eventsDropped} dropped)` : ''}${of ? `: ${line(tally(heard, (e) => e[of]))}` : ''}, marks ${d.marks.length}`);
        for (const e of d.events.filter((e) => e.kind === 'pass')) out.push(`    pass ${e.n} at ${e.speed}%: ${e.marks}${e.whole ? '' : ' (broken off)'}`);
      } else if (d.kind === 'strum-pattern') {
        const slots = d.events.filter((e) => e.kind === 'slot');
        out.push(`    strums ${slots.length}${d.eventsDropped ? ` (+${d.eventsDropped} dropped)` : ''}: ${line(tally(slots, (e) => e.stroke || 'rest'))}`);
      } else {
        const timing = d.events.filter((e) => e.kind === 'timing');
        const scored = timing.filter((e) => e.scoredMs !== null).map((e) => e.scoredMs);
        const mean = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;
        out.push(`    strums ${timing.length}${d.eventsDropped ? ` (+${d.eventsDropped} dropped)` : ''}, scored ${scored.length}${mean === null ? '' : `, mean ${mean} ms`}`);
      }
    }
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const path = process.argv[2];
  if (!path) {
    console.error('usage: node scripts/diagnostics/summary.mjs <arpely-diagnostics-*.json>');
    process.exit(2);
  }
  console.log(summarize(JSON.parse(readFileSync(path, 'utf8'))).join('\n'));
}
