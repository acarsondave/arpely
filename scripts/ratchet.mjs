// Ratchets: a file's line count and the number of lint/type suppressions can only go down.
// The ceilings live in scripts/ratchet.json. A file that got shorter, or a suppression that went away,
// lowers its ceiling with `npm run ratchet -- --update` in the same PR; the check fails until it does,
// so the room a cleanup made can't quietly be spent again. `--update` never raises a ceiling: growing
// past one means editing ratchet.json by hand, where the PR diff shows it.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const BASELINE = 'scripts/ratchet.json';
/** Tracked and new-but-unignored files only, so scratch output never counts. */
const ROOTS = ['src', 'scripts', ':(glob)*.js', ':(glob)*.ts'];
/** A file with no ceiling yet may be at most this long. */
const NEW_FILE_MAX = 400;
// Directive comments anywhere on a line (end-of-line and inside JSX braces too), not prose that mentions them.
const SUPPRESSION = /(\/\/|\/\*)\s*(eslint-disable|@ts-(ignore|expect-error|nocheck))/g;
const SOURCE = /\.(tsx?|m?js|css)$/;

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', ...ROOTS], { encoding: 'utf8' })
  .split('\n')
  .filter((f) => SOURCE.test(f));

const lines = {};
let suppressions = 0;
for (const file of files.sort()) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue; // deleted in the working tree, not yet in the index
  }
  lines[file] = text.trimEnd().split('\n').length;
  suppressions += text.match(SUPPRESSION)?.length ?? 0;
}

const base = JSON.parse(readFileSync(BASELINE, 'utf8'));

if (process.argv.includes('--update')) {
  const next = { suppressions: Math.min(base.suppressions, suppressions), lines: {} };
  const tooLong = [];
  for (const [file, n] of Object.entries(lines)) {
    if (file in base.lines) next.lines[file] = Math.min(base.lines[file], n);
    // A new file (a rename counts) starts under the new-file cap; --update never records more.
    else if (n <= NEW_FILE_MAX) next.lines[file] = n;
    else tooLong.push(`${file}: ${n} lines, a new file may have ${NEW_FILE_MAX}`);
  }
  writeFileSync(BASELINE, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`ratchet: ${BASELINE} updated (${Object.keys(next.lines).length} files, ${next.suppressions} suppressions)`);
  if (tooLong.length) console.error(`ratchet: not recorded, over the new-file cap\n  ${tooLong.join('\n  ')}`);
  process.exit(tooLong.length ? 1 : 0);
}

const grew = [];
const slack = [];
for (const [file, n] of Object.entries(lines)) {
  const cap = base.lines[file] ?? NEW_FILE_MAX;
  if (n > cap) grew.push(`${file}: ${n} lines, the ceiling is ${cap}${file in base.lines ? '' : ' for a new file'}`);
  else if (file in base.lines && n < cap) slack.push(`${file}: ${n} lines, ceiling still ${cap}`);
  else if (!(file in base.lines)) slack.push(`${file}: new, no ceiling recorded`);
}
for (const file of Object.keys(base.lines)) if (!(file in lines)) slack.push(`${file}: gone, ceiling still recorded`);
if (suppressions > base.suppressions) grew.push(`${suppressions} eslint-disable/@ts-ignore/@ts-expect-error/@ts-nocheck, the ceiling is ${base.suppressions}`);
else if (suppressions < base.suppressions) slack.push(`${suppressions} suppressions, ceiling still ${base.suppressions}`);

if (grew.length) console.error(`ratchet: over the ceiling\n  ${grew.join('\n  ')}\nSplit the file or remove the suppression.`);
if (slack.length) console.error(`ratchet: ceilings to lower\n  ${slack.join('\n  ')}\nRun \`npm run ratchet -- --update\` and commit ${BASELINE}.`);
if (grew.length || slack.length) process.exit(1);
console.log(`ratchet: ${Object.keys(lines).length} files and ${suppressions} suppressions at their ceilings`);
