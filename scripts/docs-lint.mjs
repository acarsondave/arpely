// Keeps the docs true: every path, npm script and app route they name in backticks must exist, and none uses an
// em dash. A path git ignores, like `.verify/`, passes, because it may not be there yet. The files in docs/ also
// name files relative to the folder they describe, so there only paths from the repo root (`src/...`) are checked.
import { spawnSync } from 'node:child_process';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { appRouteOf } from '../src/app/paths.ts';

const ROOT_DOCS = ['CONTRIBUTING.md', 'README.md', 'THIRD_PARTY_NOTICES.md'];
const DOCS = [...ROOT_DOCS, ...globSync('docs/*.md').sort()];
const ROOTED = /^(src|scripts|public|docs|vendor)\//;
const scripts = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).scripts);
const problems = [];
const ignored = (path) => spawnSync('git', ['check-ignore', '-q', path]).status === 0;

for (const doc of DOCS) {
  const lines = readFileSync(doc, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (line.includes('\u2014')) problems.push(`${doc}:${i + 1}: em dash; use a colon, comma or full stop (or leave a table cell empty)`);
    for (const [, code] of line.matchAll(/`([^`]+)`/g)) {
      const at = `${doc}:${i + 1}`;
      const npm = /^npm run ([\w:-]+)/.exec(code);
      if (npm) {
        if (!scripts.includes(npm[1])) problems.push(`${at}: no npm script "${npm[1]}"`);
        continue;
      }
      // `src/a.ts:12` (or `:12:5`, `:12-20`) names a spot in a file: check the file.
      const word = code.split(/\s/)[0].replace(/(:\d+)+(-\d+)?$/, '');
      if (!ROOT_DOCS.includes(doc) && !ROOTED.test(word) && !word.startsWith('/')) continue;
      if (ROOTED.test(word) && /[*?{]/.test(word)) {
        if (!globSync(word).length) problems.push(`${at}: nothing matches "${word}"`);
        continue;
      }
      // A bare `/word` is an app route unless it names a system directory such as `/tmp`.
      if (word.startsWith('/') && !word.includes('.') && !/^\/(root|tmp|etc|usr|var|opt|home)(\/|$)/.test(word)) {
        if (!appRouteOf(word)) problems.push(`${at}: no app route or path "${word}"`);
      } else if (/^\.?[\w.-]+(\/[\w.-]*)+$|^[\w-]+\.(md|json|ts|tsx|mjs|js|css|html)$/.test(word) && !/^https?:/.test(word)) {
        if (!existsSync(word) && !ignored(word)) problems.push(`${at}: no file "${word}"`);
      }
    }
  });
}

if (problems.length) {
  console.error(`docs-lint: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`docs-lint: ${DOCS.join(', ')} ok`);
