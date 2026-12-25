import { chordsOf, type Chorded } from '../plan/barChords';

/** The widest a name is drawn at full size, in em: past three letters ("Bbmaj7") it shrinks to the room "F#m" takes. */
const WIDEST = 1.94;
/** A row wider than this, in em, would be too small to read, so its two chords stack. */
const ROW = 4.6;
/** Between two chords of a bar, in em: room for the pill around the one being played. */
const GAP = 0.6;
/** About how wide a name is in em, its quality set at 0.72. */
export const wide = (c: string) => 0.82 + [...c.slice(1)].reduce((w, x) => w + (x === 'm' ? 0.68 : 0.44), 0);

/** The room a chart's longest name needs: every bar is sized for it, so names in one chart match. One past WIDEST shrinks alone. */
export const widestOf = (chords: readonly string[]) => Math.min(WIDEST, Math.max(0, ...chords.map(wide)));
/** A lone name's size: `max`, or less where the box (a container) leaves it too little beside `rest` px of other things. */
export const nameSize = (c: string, max: string, rest: number) => `min(${max}, calc((100cqw - ${rest}px) / ${Math.min(WIDEST, wide(c)).toFixed(2)}))`;

/** A chord name with its quality set smaller, the way a chart prints "Em". */
export function ChordName({ c, scale = 0.72, whole }: { c: string; scale?: number; whole?: boolean }) {
  const name = (
    <>
      {c[0]}
      {c.length > 1 && <span style={{ fontSize: `${scale}em` }}>{c.slice(1)}</span>}
    </>
  );
  return !whole && wide(c) > WIDEST ? <span style={{ fontSize: `${WIDEST / wide(c)}em` }}>{name}</span> : name;
}

/**
 * A bar's chords in its chart cell, read left to right (three or more, or two long names, take two rows). They are drawn at
 * `size` and shrink together until they fit the cell, so a split bar never widens its column. `widest` is the chart's
 * longest name (widestOf). `on` marks the one being played with `pill`, whose edge the 4px leaves room for.
 */
export function BarChords({ bar, size, widest = 0, on = -1, pill = '', center }: { bar: Chorded; size: string; widest?: number; on?: number; pill?: string; center?: boolean }) {
  const chords = chordsOf(bar);
  const across = (r: typeof chords) => r.reduce((w, c) => w + wide(c.chord), (r.length - 1) * GAP);
  const per = chords.length > 2 || across(chords) > ROW ? Math.ceil(chords.length / 2) : chords.length;
  const rows = per === chords.length ? [chords] : [chords.slice(0, per), chords.slice(per)];
  const em = Math.max(widest, ...rows.map(across));
  return (
    <span className="@container min-w-0 flex-1">
      <span className={`flex flex-col gap-[0.35em] leading-none ${center ? 'items-center' : 'items-start'}`} style={{ fontSize: `min(${size}, ${rows.length > 1 ? '1.125rem, ' : ''}calc((100cqw - 4px) / ${em.toFixed(2)}))` }}>
        {rows.map((r, ri) => (
          <span key={ri} className="flex items-baseline" style={{ gap: `${GAP}em` }}>
            {r.map((c, i) => (
              <span key={c.at} className={`whitespace-nowrap ${ri * per + i === on ? pill : ''}`}>
                <ChordName c={c.chord} whole />
              </span>
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}
