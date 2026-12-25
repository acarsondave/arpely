// Copies one voice's QA-passed clips into public/coach/<id>.<hash>/ with the manifest the app reads, and lists
// the voice in src/audio/coachVoices.json.
//
//   node scripts/coach/publish.mjs VOICE_DIR ID     # VOICE_DIR holds qa.json and pack/ from qa.py, speaker.py, pick.py and level.py, in that order
//
// The manifest lists, per situation, each passing take's index and length in ms. The app times the coached
// intro by those lengths, so a take that failed QA is left out rather than shipped with a guess. The folder is
// named by a hash of its bytes: a republished voice gets new addresses, so no cache can play an old clip
// against the new manifest's timing.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The situation whose take nearest 3 s plays as the voice's preview in Settings: long enough to hear the voice. */
const PREVIEW = 'session_start';

const [dir, id] = process.argv.slice(2);
if (!dir || !/^[a-z0-9-]+$/.test(id ?? '')) {
  console.error('usage: node scripts/coach/publish.mjs VOICE_DIR ID');
  process.exit(2);
}
const { lines, optional = [] } = JSON.parse(readFileSync(new URL('./lines.json', import.meta.url), 'utf8'));
const qa = JSON.parse(readFileSync(join(dir, 'qa.json'), 'utf8'));
const skipped = [['voice', 'speaker.py'], ['lufs', 'level.py']].find(([score]) => Object.values(qa).some((clip) => clip.ok && typeof clip[score] !== 'number'));
if (skipped) {
  console.error(`not published: run ${skipped[1]} first, some clips haven't been through it`);
  process.exit(1);
}
// Built beside the published voice and swapped in only when complete, so a failed run leaves the old one.
const root = new URL('../../public/coach/', import.meta.url);
const out = new URL(`./.next-${id}/`, import.meta.url); // Outside public/, so a crash never ships it.
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const manifest = {};
const missing = [];
const hash = createHash('sha256');
let bytes = 0;
for (const [key, texts] of Object.entries(lines)) {
  const takes = [];
  texts.forEach((_, i) => {
    const name = `${key}-${i}`;
    if (!qa[name]?.ok) return;
    copyFileSync(join(dir, 'pack', `${name}.m4a`), new URL(`${name}.m4a`, out));
    const data = readFileSync(new URL(`${name}.m4a`, out));
    bytes += data.length;
    hash.update(name).update(data);
    takes.push([i, Math.round(qa[name].dur * 1000)]);
  });
  if (takes.length > 0) manifest[key] = takes;
  else if (!optional.includes(key)) missing.push(key); // The app does without an optional one (`has()` in coach.ts).
}
// Value lines (`best_count-23`) are one take each, QA'd under their own id. A missing one is fine: the app
// falls back to the general line for that situation (`has()` in coach.ts). Shipped as take 0, `<id>-0.m4a`.
const values = JSON.parse(execFileSync('node', [new URL('./values.mjs', import.meta.url).pathname, '--json'], { encoding: 'utf8' }));
let valueTakes = 0;
for (const name of Object.keys(values)) {
  if (name in manifest) throw new Error(`value line ${name} clashes with a situation`);
  if (!qa[name]?.ok) continue;
  copyFileSync(join(dir, 'pack', `${name}.m4a`), new URL(`${name}-0.m4a`, out));
  const data = readFileSync(new URL(`${name}-0.m4a`, out));
  bytes += data.length;
  hash.update(`${name}-0`).update(data);
  manifest[name] = [[0, Math.round(qa[name].dur * 1000)]];
  valueTakes++;
}
// A situation with no passing take would leave the coach silent there: publish only complete voices.
if (missing.length) {
  rmSync(out, { recursive: true, force: true });
  console.error(`not published: no passing take for ${missing.join(', ')}`);
  process.exit(1);
}
const json = JSON.stringify({ lines: manifest }) + '\n';
writeFileSync(new URL('manifest.json', out), json);
bytes += json.length;
const folder = `${id}.${hash.update(json).digest('hex').slice(0, 8)}`;
mkdirSync(root, { recursive: true }); // Absent until the first voice ships.
for (const old of readdirSync(root)) if (old === id || old.startsWith(`${id}.`)) rmSync(new URL(old, root), { recursive: true, force: true });
renameSync(out, new URL(`${folder}/`, root));
const files = readdirSync(new URL(`${folder}/`, root)).length;
const take = manifest[PREVIEW].reduce((a, b) => (Math.abs(b[1] - 3000) < Math.abs(a[1] - 3000) ? b : a));
const listPath = new URL('../../src/audio/coachVoices.json', import.meta.url);
// `default` (the voice the app ships with) is set by hand; this keeps it.
const list = JSON.parse(readFileSync(listPath, 'utf8'));
list.voices[id] = { dir: folder, bytes, files, preview: `${PREVIEW}-${take[0]}` };
list.voices = Object.fromEntries(Object.entries(list.voices).sort());
writeFileSync(listPath, JSON.stringify(list, null, 2) + '\n');
const takes = Object.values(manifest).reduce((n, t) => n + t.length, 0);
console.log(`${folder}: ${takes} takes (${valueTakes}/${Object.keys(values).length} value lines), ${(bytes / 1e6).toFixed(2)} MB, ${files} files; optional left out: ${optional.filter((key) => !manifest[key]).join(', ') || 'none'}`);
