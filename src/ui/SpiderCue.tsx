import type { Task } from '../store/model';

/**
 * Spider walk shown, not described: fingers 1-2-3-4 on one fret each, across every string, up then
 * back. It replaces the "frets 1-2-3-4, every string" caption.
 */
export function SpiderCue({ big, fret = 1 }: { big: boolean; fret?: number }) {
  const strings = 6;
  const frets = 4;
  const w = big ? 410 : 300;
  const h = big ? 176 : 128;
  const padL = 14;
  const padR = big ? 52 : 40;
  const padY = big ? 18 : 15;
  const fw = (w - padL - padR) / frets;
  const fx = (f: number) => padL + fw * (f + 0.5);
  const sy = (s: number) => padY + ((h - padY * 2) / (strings - 1)) * s;
  const r = big ? 14 : 11;
  const ax = w - padR / 2;
  return (
    // Scales down with the column: at 320 wide a phone page leaves 288px, less than the 300 drawn.
    <svg viewBox={`0 0 ${w} ${h}`} className="mx-auto block h-auto max-w-full" style={{ width: w }} role="img" aria-label={`Fingers 1 to 4 on frets ${fret} to ${fret + 3}, across every string, up and back`}>
      {Array.from({ length: frets + 1 }, (_, f) => (
        <line key={f} x1={padL + fw * f} x2={padL + fw * f} y1={sy(0)} y2={sy(5)} stroke="var(--label3-graphic)" strokeWidth={f ? 1.5 : 5} />
      ))}
      {Array.from({ length: strings }, (_, s) => (
        <line key={s} x1={padL} x2={w - padR + 8} y1={sy(s)} y2={sy(s)} stroke="var(--label2)" strokeWidth={1.25} />
      ))}
      {Array.from({ length: frets }, (_, f) => (
        <g key={f}>
          {/* The walk climbs from the low string: the trail fades toward the high strings it reaches last. */}
          {[0, 1, 2, 3, 4].map((s) => (
            <circle key={s} cx={fx(f)} cy={sy(s)} r={big ? 6 : 5} fill="var(--tint)" opacity={0.4 + (4 - s) * 0.1} />
          ))}
          <circle cx={fx(f)} cy={sy(5)} r={r} fill="var(--tint)" />
          <text x={fx(f)} y={sy(5)} dy="0.35em" textAnchor="middle" fill="var(--on-tint)" fontWeight="700" fontSize={big ? 16 : 14}>
            {f + 1}
          </text>
        </g>
      ))}
      <g stroke="var(--label2)" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <line x1={ax} y1={sy(5) - 4} x2={ax} y2={sy(0) + 4} />
        <path d={`M ${ax - 6} ${sy(0) + 11} L ${ax} ${sy(0) + 4} L ${ax + 6} ${sy(0) + 11}`} />
        <path d={`M ${ax - 6} ${sy(5) - 11} L ${ax} ${sy(5) - 4} L ${ax + 6} ${sy(5) - 11}`} />
      </g>
    </svg>
  );
}

/** A spider walk has no drill of its own; its name is how the routine says what to play. */
export const isSpiderWalk = (task: Task) => task.drill === 'none' && /spider/i.test(task.title);
