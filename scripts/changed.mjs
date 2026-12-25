// Lint or test only what this branch touched: `node scripts/changed.mjs lint|test`. Lint also runs the
// ratchet (the whole repo, about a second): a file that grew past its ceiling shows up here,
// not only in `npm run check`.
// "Touched" = committed since the base (BASE, default origin/main), staged, unstaged and untracked.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const mode = process.argv[2];
if (mode !== 'lint' && mode !== 'test') {
  console.error('Usage: node scripts/changed.mjs lint|test');
  process.exit(2);
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean);
const base = process.env.BASE ?? 'origin/main';
const files = [
  ...new Set([
    ...git('diff', '--name-only', `${base}...HEAD`),
    ...git('diff', '--name-only', 'HEAD'),
    ...git('ls-files', '--others', '--exclude-standard'),
  ]),
].filter((f) => existsSync(f) && /\.(tsx?|m?js)$/.test(f));

const ratchetFailed = mode === 'lint' && spawnSync('node', ['scripts/ratchet.mjs'], { stdio: 'inherit' }).status !== 0;

if (files.length === 0) {
  console.log(`changed.mjs: no source files changed since ${base}`);
  process.exit(ratchetFailed ? 1 : 0);
}
console.log(`changed.mjs ${mode}: ${files.length} changed file${files.length === 1 ? '' : 's'}`);
// Quiet by design: ESLint prints only problems, Vitest a dot per test and the failures.
const [cmd, args] =
  mode === 'lint' ? ['eslint', ['--no-warn-ignored', ...files]] : ['vitest', ['related', '--run', '--passWithNoTests', '--reporter=dot', ...files]];
const run = spawnSync('npx', [cmd, ...args], { stdio: 'inherit' });
process.exit(run.status !== 0 || ratchetFailed ? 1 : 0);
