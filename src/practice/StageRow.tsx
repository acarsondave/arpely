import type { ReactNode } from 'react';

/**
 * The desktop stage's row: the letter asked for (sized by `stageGlyph`), then its shape. One row at every
 * width: beside a session log the letter shrinks to fit, it never wraps above the shape. Room and size come
 * from the widest name in the drill, so the row holds still from chord to chord.
 */
export function StageRow({ names, children, card }: { names: readonly string[]; children: ReactNode; card?: ReactNode }) {
  return (
    <div className="flex w-full items-center justify-center gap-(--gap-stage)">
      <div className="@container flex min-w-0 flex-col items-center" style={{ flex: `0 1 calc(var(--glyph-stage) * ${ems(names)})` }}>
        {children}
      </div>
      {card && <div className="shrink-0">{card}</div>}
    </div>
  );
}

/** A chord's name at stage size: the root leads and the rest is set smaller, as charts do, so Fmaj7 still reads from the chair. */
export function StageName({ name }: { name: string }) {
  const [root, rest] = split(name);
  return (
    <>
      {root}
      {rest && <span style={{ fontSize: `${REST}em` }}>{rest}</span>}
    </>
  );
}

const REST = 0.5;
const split = (name: string) => (/^([A-G][#b♯♭]?)(.*)$/.exec(name)?.slice(1) ?? [name, '']) as [string, string];

/** Bold advance widths in ems: the wider of SF Pro Display and Roboto, rounded up. Anything unlisted takes the widest digit's. */
const EM: Record<string, number> = { A: 0.7, B: 0.65, C: 0.72, D: 0.71, E: 0.58, F: 0.56, G: 0.74, m: 0.88, a: 0.56, d: 0.6, j: 0.27, s: 0.53, u: 0.59 };
const wide = (text: string) => [...text].reduce((sum, c) => sum + (EM[c] ?? 0.66), 0);
const width = ([root, rest]: readonly [string, string]) => wide(root) + wide(rest) * REST;
const ems = (names: readonly string[]) => Math.max(...names.map((n) => width(split(n)))).toFixed(2);

/** The letter's size: the stage's own, or what fits the room the row leaves it. */
export const stageGlyph = (names: readonly string[]) => `min(var(--glyph-stage), 100cqw / ${ems(names)})`;
