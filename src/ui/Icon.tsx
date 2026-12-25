import { useId, type SVGProps } from 'react';

/** One Hugeicons glyph: [tag, attributes] pairs on a 24px grid (`@hugeicons/core-free-icons/<Name>Icon`). */
export type IconData = readonly (readonly [string, { readonly [key: string]: string | number }])[];

/**
 * regular and bold are the outline at --icon-stroke and --icon-stroke-bold. The free set has no solid
 * style, so fill is made here: the glyph's closed outer shapes are filled and the details inside it are cut out
 * of the fill, the way a solid icon is drawn. duotone washes those shapes at --icon-wash. A glyph made only of open lines
 * (a check, an ear) has nothing to fill and draws at the bold stroke instead.
 */
type IconWeight = 'regular' | 'bold' | 'fill' | 'duotone';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'ref' | 'children'> & { size?: number; weight?: IconWeight };
export type IconComponent = ((props: IconProps) => React.JSX.Element) & { displayName?: string };

type Box = [number, number, number, number];
type Part = { tag: string; attrs: Record<string, string | number>; box: Box; closed: boolean };

// Hugeicons writes only absolute M, L, H, V, C and Z, so walking the points (curve handles included)
// bounds a shape closely enough to tell the outer shape from the details inside it. Anything else
// (a relative or arc command) fails loudly rather than mis-sorting a fill.
function pointsOf(d: string): [number, number][] {
  const points: [number, number][] = [];
  let x = 0;
  let y = 0;
  for (const [, cmd, args] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const n = (args ?? '').match(/-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/gi)?.map(Number) ?? [];
    if (cmd === 'H') n.forEach((v) => points.push([(x = v), y]));
    else if (cmd === 'V') n.forEach((v) => points.push([x, (y = v)]));
    else if (cmd === 'M' || cmd === 'L' || cmd === 'C') for (let i = 0; i + 1 < n.length; i += 2) points.push([(x = n[i] as number), (y = n[i + 1] as number)]);
    else if (cmd !== 'Z' && cmd !== 'z') throw new Error(`Icon path uses ${cmd}; only absolute M L H V C Z are read`);
  }
  return points;
}

function boxOf(tag: string, a: Record<string, string | number>): Box {
  const n = (k: string) => Number(a[k] ?? 0);
  if (tag === 'circle') return [n('cx') - n('r'), n('cy') - n('r'), n('cx') + n('r'), n('cy') + n('r')];
  if (tag === 'ellipse') return [n('cx') - n('rx'), n('cy') - n('ry'), n('cx') + n('rx'), n('cy') + n('ry')];
  if (tag === 'rect') return [n('x'), n('y'), n('x') + n('width'), n('y') + n('height')];
  if (tag === 'line') return [Math.min(n('x1'), n('x2')), Math.min(n('y1'), n('y2')), Math.max(n('x1'), n('x2')), Math.max(n('y1'), n('y2'))];
  const pts = pointsOf(String(a.d ?? ''));
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
}

const area = ([x0, y0, x1, y1]: Box) => (x1 - x0) * (y1 - y0);
const inside = (b: Box, o: Box) => b[0] >= o[0] - 0.5 && b[1] >= o[1] - 0.5 && b[2] <= o[2] + 0.5 && b[3] <= o[3] + 0.5;

function partsOf(data: IconData): { parts: Part[]; outers: Part[] } {
  const parts = data.map(([tag, raw]) => {
    // The stroke comes from the token on the <svg>; a per-element width or colour would override it.
    const attrs = Object.fromEntries(Object.entries(raw).filter(([k]) => !OWNED.has(k)));
    // A path is a fillable shape only when every subpath closes: `M…Z M…` with an open tail is a line.
    const closed = tag === 'path' ? String(attrs.d).split(/(?=M)/).every((sub) => /z\s*$/i.test(sub)) : tag !== 'line' && tag !== 'polyline';
    return { tag, attrs, box: boxOf(tag, attrs), closed };
  });
  // Outer shapes are closed parts no other closed part contains: both bars of Pause, the body of a mic.
  const closed = parts.filter((p) => p.closed);
  const outers = closed.filter((p) => !closed.some((o) => o !== p && area(o.box) > area(p.box) && inside(p.box, o.box)));
  return { parts, outers };
}

const OWNED = new Set(['key', 'stroke', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin']);

const draw = (p: Part, key: number, extra?: SVGProps<SVGPathElement>) => {
  const Tag = p.tag as 'path';
  return <Tag key={key} {...(p.attrs as object)} {...extra} />;
};

function Glyph({ shape, size = 24, weight = 'regular', style, ...rest }: IconProps & { shape: ReturnType<typeof partsOf> }) {
  // useId's colons would need escaping inside url(#…).
  const id = `icon${useId().replace(/[^\w-]/g, '')}`;
  const { parts, outers } = shape;
  // Decorative unless the caller names it: most icons sit beside a text label.
  const named = rest['aria-label'] !== undefined || rest['aria-labelledby'] !== undefined;
  // At 18px and below the 1.5 outline thins to about a pixel, which grey on black loses; --icon-stroke-small
  // makes up for it in dark and equals the regular stroke in light.
  const thin = size <= 18 ? 'var(--icon-stroke-small)' : 'var(--icon-stroke)';
  const stroke = weight === 'regular' || weight === 'duotone' ? thin : 'var(--icon-stroke-bold)';
  const svg = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    // The stroke is the token's, not the caller's: one weight across the set.
    style: { strokeWidth: stroke, flexShrink: 0, ...style },
    'aria-hidden': named ? undefined : true,
    ...rest,
  };
  if (outers.length === 0 || weight === 'regular' || weight === 'bold') return <svg {...svg}>{parts.map((p, i) => draw(p, i))}</svg>;

  if (weight === 'duotone') {
    return (
      <svg {...svg}>
        {outers.map((p, i) => draw(p, -1 - i, { fill: 'currentColor', stroke: 'none', style: { opacity: 'var(--icon-wash)' } }))}
        {parts.map((p, i) => draw(p, i))}
      </svg>
    );
  }

  // Details wholly inside an outer shape are cut out of it; anything reaching past it stays a stroke.
  const cut = parts.filter((p) => !outers.includes(p) && outers.some((o) => inside(p.box, o.box)));
  const outside = parts.filter((p) => !outers.includes(p) && !cut.includes(p));
  return (
    <svg {...svg}>
      <mask id={id} maskUnits="userSpaceOnUse" x="-2" y="-2" width="28" height="28">
        <rect x="-2" y="-2" width="28" height="28" fill="black" stroke="none" />
        {outers.map((p, i) => draw(p, -1 - i, { fill: 'white', stroke: 'white' }))}
        {cut.map((p, i) => draw(p, i, { stroke: 'black', fill: p.attrs.fill ? 'black' : 'none' }))}
      </mask>
      <rect x="-2" y="-2" width="28" height="28" fill="currentColor" stroke="none" mask={`url(#${id})`} />
      {outside.map((p, i) => draw(p, i))}
    </svg>
  );
}

/** Names one glyph so call sites read `<Play size={22} weight="fill" />`. Every icon in the app goes through here. */
export function icon(data: IconData, name: string): IconComponent {
  // Sorted once per glyph, on its first draw: sorting all of them as the app starts held up a phone's first screen.
  let shape: ReturnType<typeof partsOf> | undefined;
  const C = (props: IconProps) => <Glyph shape={(shape ??= partsOf(data))} {...props} />;
  C.displayName = name;
  return C;
}
