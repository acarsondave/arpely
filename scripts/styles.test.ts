import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '../src');
const STYLES = join(SRC, 'app/styles.css');

/** Every class name styles.css defines, as a plain selector or an @utility. */
function customClasses() {
  const css = readFileSync(STYLES, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set([...css.matchAll(/(?:\.|@utility\s+)([a-z][\w-]*)/g)].map((m) => m[1]));
}

/** The utility a candidate applies once its variants (`hover:`, `[&>*+*]:`, `supports-(…):`) and `!` are gone. */
function base(candidate: string) {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < candidate.length; i++) {
    const c = candidate[i];
    if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === ':' && depth === 0) start = i + 1;
  }
  return start === 0 ? null : candidate.slice(start).replace(/^!|!$/g, '');
}

describe('styles.css', () => {
  // Tailwind 4 only applies a variant to classes declared with @utility; on a plain class the variant
  // compiles to nothing and the style silently never shows. Tailwind itself is the judge here.
  it('compiles every custom class used behind a variant', async () => {
    const custom = customClasses();
    const scanner = new Scanner({ sources: [{ base: SRC, pattern: '**/*.{ts,tsx}', negated: false }] });
    const all = scanner.scan();
    // Prove the scanner read src, so an empty filter below means "no variants on custom classes".
    expect(all).toContain('press');
    const candidates = all.filter((c) => {
      const b = base(c);
      return b !== null && custom.has(b);
    });

    const tailwind = await compile(readFileSync(STYLES, 'utf8'), { base: join(SRC, 'app'), onDependency: () => {} });
    // build() keeps what it has emitted, so a candidate that adds nothing compiled to nothing.
    let size = tailwind.build([]).length;
    const misses = candidates.filter((c) => {
      const next = tailwind.build([c]).length;
      const emitted = next > size;
      size = next;
      return !emitted;
    });
    expect(misses).toEqual([]);
  });

  // .card-edge is a plain class, so it outranks every layered utility: a ring or shadow handed to a
  // plain Button never draws (Count it as done). The outline kind is the ringed cell pill.
  it('hands no ring or shadow to a plain Button', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && !f.includes('.test.'));
    const misses = files.flatMap((f) =>
      buttonTags(readFileSync(join(SRC, f), 'utf8'))
        .filter((tag) => /\bkind="plain"/.test(tag))
        // Any class string in the tag counts, ternary branches included; an !important one is let through.
        .filter((tag) => /(^|[\s`"'{])(ring|shadow)-[^\s`"']*[^!\s`"'](?=[\s`"']|$)/.test(tag.replace(/\bkind="plain"/, '')))
        .map(() => f),
    );
    expect(misses).toEqual([]);
  });

  it('reads a Button tag whole, whatever order its props come in', () => {
    const [tag] = buttonTags('<Button className={on ? "ring-1" : ""} onClick={() => go()} kind="plain">x</Button>');
    expect(tag).toContain('kind="plain"');
    expect(tag).toContain('ring-1');
  });
});

/** Each `<Button ...>` opening tag in a file, read to its closing `>` past braces and quotes in its props. */
function buttonTags(src: string): string[] {
  const tags: string[] = [];
  for (const m of src.matchAll(/<Button\b/g)) {
    let depth = 0;
    let quote = '';
    let i = m.index + m[0].length;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) {
        if (c === quote) quote = '';
      } else if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    tags.push(src.slice(m.index, i + 1));
  }
  return tags;
}
