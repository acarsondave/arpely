import { memo, type ReactNode } from 'react';
import type { Stroke } from './chartTab';
import type { Mark, Note } from './model';

/*
 * What tab writes around the frets, drawn over a TabStaff on the same slots: hammer-ons and pull-offs as an arc to the
 * next note, slides as a line to it, bends, vibrato, muted strings, and a repeat strum as the
 * same shape on one quiet pill, so it reads as one move of the hand.
 */

/** How far a bend goes, the way tab books say it. */
const BEND: Record<number, string> = { 1: '½', 2: 'full', 3: '1½', 4: '2' };

const LETTER = 14; // px an H or P needs

type Props = { notes: readonly Note[]; marks: readonly Mark[]; strokes: readonly Stroke[]; slots: number; px: number; gap: number; top: number; now?: number; /** Slots in view before the playhead. */ behind?: number };

export const Marks = memo(function Marks({ notes, marks, strokes, slots, px, gap, top, now, behind }: Props) {
  const x = (t: number) => (t + 0.5) * px;
  const y = (s: number) => top + s * gap;
  const r = gap * 0.46; // a fret's chip
  const ink = (t: number) => (t === now ? 'var(--tint)' : 'var(--label2)');
  /** Whether the note at `t` is about to leave the view, or has. */
  const leaving = (t: number) => now !== undefined && behind !== undefined && now - t >= behind;
  // Cut out of the string it sits on, the way the fret numbers are.
  const word = (t: number, at: { x: number; y: number }, say: string) => (
    <text x={at.x} y={at.y} textAnchor="middle" fill={t === now ? 'var(--tint-text)' : 'var(--label2)'} fontWeight={600} style={{ fontSize: 'var(--text-footnote)', stroke: 'var(--cell)', strokeWidth: 4, paintOrder: 'stroke' }}>
      {say}
    </text>
  );
  const draw = (m: Mark): ReactNode => {
    const [cx, cy] = [x(m.t), y(m.s)];
    if (m.k === 'x')
      return (
        <>
          <circle cx={cx} cy={cy} r={r * 0.8} fill="var(--cell)" />
          <path d={`M${cx - r * 0.4} ${cy - r * 0.4}l${r * 0.8} ${r * 0.8}m0 ${-r * 0.8}l${-r * 0.8} ${r * 0.8}`} />
        </>
      );
    if (m.k === '~') return <path d={`M${cx + r} ${cy}q${px / 12} ${-gap / 5} ${px / 6} 0${`t${px / 6} 0`.repeat(4)}`} />;
    if (m.k === 'b') {
      const fret = notes.find((n) => n.s === m.s && n.t === m.t)?.f;
      const far = m.to !== undefined && fret !== undefined ? BEND[m.to - fret] : undefined;
      // Up over its own fret and named above the staff, clear of the next slot's note. Under another note of the same
      // chord it goes up between the slots instead.
      const under = notes.some((n) => n.t === m.t && n.s < m.s);
      const tip = { x: under ? cx + px / 2 : cx, y: top - r * (m.s ? 0.7 : 1.35) };
      const stem = under ? `M${cx + r} ${cy}Q${tip.x} ${cy} ${tip.x} ${cy - gap * 0.4}` : `M${tip.x} ${cy - r - 1}`;
      return (
        <>
          <path d={`${stem}V${tip.y}m${-gap * 0.12} ${gap * 0.14}l${gap * 0.12} ${-gap * 0.14}l${gap * 0.12} ${gap * 0.14}`} />
          {far && word(m.t, { x: tip.x, y: tip.y - r * 0.3 - 2 }, far)}
        </>
      );
    }
    const next = notes.find((n) => n.s === m.s && n.t > m.t);
    if (!next) return null;
    // A line or arc with the fret it starts from gone would be a stray at the edge.
    if (leaving(m.t) && next.t < (now ?? 0)) return null;
    const nx = x(next.t);
    if (m.k === '/' || m.k === '\\') {
      const rise = (m.k === '/' ? -1 : 1) * gap * 0.22;
      // A long slide outlasts its first fret on a phone: what's drawn then is what's left of it, from the playhead.
      const sx = Math.min(leaving(m.t) ? x(now ?? m.t) : cx + r + 1, nx - r - px / 4);
      return <path d={`M${sx} ${cy - rise}L${nx - r - 1} ${cy + rise}`} />;
    }
    const lift = cy - r * 0.9;
    // On its own string between the two frets, as text tab writes 0h2: above the arc it would cover the next string's
    // note. Frets in neighbouring slots leave no room there, so it goes in the gap over them.
    const between = nx - cx - 2 * r >= LETTER;
    return (
      <>
        <path d={`M${cx} ${lift}Q${(cx + nx) / 2} ${lift - gap * 0.5} ${nx} ${lift}`} />
        {word(m.t, { x: (cx + nx) / 2, y: (between ? cy : cy - gap / 2) + LETTER / 3 }, m.k.toUpperCase())}
      </>
    );
  };
  return (
    <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width={slots * px} height={top + gap * 5.7} aria-hidden>
      {strokes.map((k) => {
        const [high, low] = [k.shape[0]?.s ?? 0, k.shape.at(-1)?.s ?? 0];
        const on = k.t === now;
        return (
          <g key={k.t}>
            <rect x={x(k.t) - r} y={y(high) - r} width={r * 2} height={(low - high) * gap + r * 2} rx={r} fill={on ? 'var(--tint)' : 'var(--cell2)'} />
            {k.shape.map(({ s, f }) => (
              <text key={s} x={x(k.t)} y={y(s)} textAnchor="middle" dominantBaseline="central" className="num" fill={on ? 'var(--on-tint)' : 'var(--label2)'} fontWeight={600} style={{ fontSize: gap * 0.6 }}>
                {f}
              </text>
            ))}
          </g>
        );
      })}
      {marks.map((m) => (
        <g key={`${m.t}-${m.s}`} fill="none" stroke={ink(m.t)} strokeWidth={Math.max(1.5, gap * 0.06)} strokeLinecap="round" strokeLinejoin="round">
          {draw(m)}
        </g>
      ))}
    </svg>
  );
});
