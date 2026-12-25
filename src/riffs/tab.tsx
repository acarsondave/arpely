/* riffs: the tab staff and the fretboard. Feedback grammar follows DESIGN.md §7 / S2:
 *   heard  -> the digit itself turns ok-green on an ok-filled chip (solid = heard, the non-colour cue); the newest pulses once.
 *   wrong  -> the right fret stays neutral; the chip edge is --bad; the fret actually played sits beside it as a small
 *             struck-through ghost with the ✕ glyph (same idiom as S2's struck-through chord chip).
 *   missed -> hollow, dashed outline, dimmed digit (dashed = not heard, readable without colour).
 *   free   -> a flat grey chip: shown to be played, never judged (two or more pitches at once).
 *   now    -> tint ring under the tint playhead (tint = "now").
 * Tokens only: no raw hex, no px font sizes (type comes from the text-* scale). */
import { Metronome } from '../ui/icons';
import { useLayoutEffect, useRef, useState } from 'react';
import { beatIn, type Count } from './count';
import { STRINGS, type Note, type Live } from './model';
import { WEAK } from './session';
import { chipWidth } from './ghost';
import { countInFor, countInSlots } from './startSpeed';
import { WrongBadges } from './WrongBadge';

export type Size = 'xs' | 'sm' | 'md' | 'lg';
const GAP: Record<Size, number> = { xs: 9, sm: 24, md: 28, lg: 36 };
/** TabStaff 'md' string spacing: the one-line tab lays its string names and playhead on it. */
export const MD_GAP = GAP.md;
const TXT: Record<Size, string> = { xs: '', sm: 'text-subhead', md: 'text-callout', lg: 'text-title3' };
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [wh, setWh] = useState<[number, number]>([0, 0]);
  // Layout effect: measured before the first paint, so nothing lays out at width 0 and then jumps.
  useLayoutEffect(() => {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setWh([r.width, r.height]);
    const ro = new ResizeObserver(([e]) => e && setWh([e.contentRect.width, e.contentRect.height]));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, wh[0], wh[1]] as const;
}
type StaffProps = {
  notes: Note[]; slots: number; bar: number; beat?: number; size?: Size;
  counts?: readonly Count[]; // what is counted on each slot, printed under the strings
  live?: Live; now?: number; view?: [number, number]; loop?: [number, number];
  countIn?: 'off' | 'idle' | number; heat?: readonly (number | undefined)[]; caret?: number; err?: { s: number; t: number };
  playback?: boolean; dimAfter?: number; label?: string; barNums?: boolean; fade?: boolean; className?: string;
  onTint?: boolean; barFrom?: number; bare?: boolean; // bare: no string names, no playhead, no loop grips (TabRoll draws its own)
  gapPx?: number; // string spacing override, for a staff fitted to the height it has
};
/** Without bar numbers the top string sits this many string gaps down. The drill, which draws wrong-note badges, always has them. */
export const BARE_TOP = 0.9;
/** Room under the strings for the count. */
const COUNT_H = 22;

/** The tab staff. Columns are slots; `view` = [from, count] scrolls a window under a fixed playhead. */
export function TabStaff({ notes, slots, bar, beat, counts, size = 'md', live = {}, now, view, loop, countIn = 'off', heat, caret, err, playback, dimAfter, label, barNums = true, fade, className = '', onTint, barFrom = 1, bare, gapPx }: StaffProps) {
  const gap = gapPx ?? GAP[size];
  const xs = size === 'xs';
  const pulse = beatIn({ bar, beat });
  const clicks = countInFor(bar, pulse);
  const pre = countIn === 'off' ? 0 : countInSlots({ notes, bar, beat });
  const total = pre + slots;
  const [from, count] = view ?? [0, total];
  const top = xs ? 4 : barNums ? gap + 6 : gap * BARE_TOP; // room for bar numbers + wrong ghosts
  const heatH = heat ? 56 : 0;
  const countH = counts ? COUNT_H : 0;
  const played = counts && new Set(notes.map((n) => n.t));
  const h = top + gap * 5 + (xs ? 4 : gap * 0.7) + countH + heatH;
  const x = (t: number) => ((pre + t + 0.5) / total) * 100;
  const xl = (t: number) => ((pre + t) / total) * 100; // left edge of a slot
  const y = (s: number) => top + s * gap;
  const chip = xs ? 5 : Math.round(gap * 0.92);
  const gutter = xs || bare ? 0 : size === 'lg' ? 30 : 22;
  const line = onTint ? 'bg-on-tint/30' : 'bg-label3/55';
  const track = (
    <div data-track className="absolute inset-y-0" style={{ left: `${(-from / count) * 100}%`, width: `${(total / count) * 100}%` }}>
      {/* loop region (behind everything) */}
      {loop && (
        <div className="absolute rounded-xl bg-tint/12 shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--tint)_55%,transparent)]!" style={{ left: `${xl(loop[0])}%`, width: `${xl(loop[1]) - xl(loop[0])}%`, top: top - gap * 0.75, height: gap * 6.5 }} aria-hidden />
      )}
      {/* strings */}
      {STRINGS.map((_, s) => <div key={s} className={`absolute h-px ${line}`} style={{ left: `${xl(-pre)}%`, right: 0, top: y(s) }} aria-hidden />)}
      {/* bar lines */}
      {Array.from({ length: slots / bar + 1 }, (_, b) => (
        <div key={b} className={`absolute w-px ${onTint ? 'bg-on-tint/40' : 'bg-label3'}`} style={{ left: `${xl(b * bar)}%`, top: y(0), height: gap * 5 }} aria-hidden />
      ))}
      {barNums && !xs && Array.from({ length: slots / bar }, (_, b) => (
        <span key={b} className={`num absolute text-footnote font-semibold ${onTint ? 'text-on-tint/80' : 'text-label2'}`} style={{ left: `calc(${xl(b * bar)}% + 6px)`, top: 0 }} aria-hidden>{b + barFrom}</span>
      ))}
      {/* count-in bar: the beats before bar 1, lit like the coached count-in */}
      {pre > 0 && (
        <div className="absolute flex items-center justify-around" style={{ left: 0, width: `${xl(0)}%`, top: y(0), height: gap * 5 }} aria-hidden>
          <Metronome size={16} weight="bold" className="absolute left-1.5 text-label2" style={{ top: -(top - 2) }} aria-hidden />
          {Array.from({ length: clicks }, (_, i) => {
            const lit = typeof countIn === 'number' && i < countIn;
            const cur = typeof countIn === 'number' && i === countIn - 1;
            return <span key={i} className={`rounded-full ${lit ? 'bg-tint' : countIn === 'idle' ? 'shadow-[inset_0_0_0_2px_var(--label3-graphic)]!' : 'bg-cell2'} ${cur ? 'fx-pop' : ''}`} style={{ width: gap * 0.62, height: gap * 0.62 }} />;
          })}
        </div>
      )}
      {/* caret (grid editor): where the next tapped note lands */}
      {caret !== undefined && (
        <>
          <div className="absolute rounded-lg bg-tint/12" style={{ left: `${xl(caret)}%`, width: `${100 / total}%`, top: y(0) - gap * 0.5, height: gap * 6 }} aria-hidden />
          <div className="rf-caret absolute w-0.5 rounded-full bg-tint" style={{ left: `${x(caret)}%`, top: y(0) - gap * 0.5, height: gap * 6 }} aria-hidden />
        </>
      )}
      {/* heat bars (result): bar height = how often that note was clean */}
      {heat && notes.map((n, i) => {
        const r = heat[i];
        // A note the session never reached has nothing to show.
        if (r === undefined) return null;
        const weak = r < WEAK;
        return (
          <div key={`h${i}`} className="absolute flex -translate-x-1/2 flex-col items-center" style={{ left: `${x(n.t)}%`, top: y(5) + gap * 0.75 + countH }} aria-hidden>
            <div className="flex h-7 w-2.5 items-end overflow-hidden rounded-full bg-cell2"><div className={`w-full rounded-full ${weak ? 'bg-bad' : 'bg-ok'}`} style={{ height: `${r * 100}%` }} /></div>
            {weak && <span className="num mt-0.5 text-footnote font-semibold text-label">{Math.round(r * 100)}%</span>}
          </div>
        );
      })}
      {/* the count: strong under a note, faint on the beats between, so the eye can keep counting */}
      {counts?.map(({ text, steady }, t) => {
        const on = played?.has(t);
        if (!text || !(on || steady || t === caret)) return null;
        const tone = t === caret ? 'font-bold text-tint-text' : onTint ? 'text-on-tint/80' : on ? 'font-bold text-label' : 'font-semibold text-label2';
        return <span key={`c${t}`} data-count={t} className={`num absolute -translate-x-1/2 text-footnote leading-none ${tone}`} style={{ left: `${x(t)}%`, top: y(5) + gap * 0.7 + 3 }} aria-hidden>{text}</span>;
      })}
      {/* playhead */}
      {now !== undefined && !bare && (
        <div className={`rf-playhead absolute -translate-x-1/2 ${playback ? 'rf-play' : ''}`} style={{ left: `${now < 0 ? (Math.max(0, pre + now) / total) * 100 : x(now)}%`, top: y(0) - gap * 0.7, height: gap * 6.4 }} aria-hidden>
          <div className="mx-auto h-full w-[3px] rounded-full bg-tint" />
          <div className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-tint" />
        </div>
      )}
      {/* notes */}
      {notes.map((n, i) => {
        const L = live[i];
        const st = L?.st ?? (playback && now !== undefined ? (n.t < Math.floor(now) ? 'played' : n.t === Math.floor(now) ? 'now' : 'todo') : 'todo');
        const outside = (loop && (n.t < loop[0] || n.t >= loop[1])) || (dimAfter !== undefined && n.t >= dimAfter);
        if (xs) return <span key={i} className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${onTint ? 'bg-on-tint' : 'bg-label2'}`} style={{ left: `${x(n.t)}%`, top: y(n.s), width: chip, height: chip }} aria-hidden />;
        const r = heat?.[i];
        const two = n.f > 9;
        const look =
          r !== undefined ? (r < WEAK ? 'bg-cell text-label shadow-[inset_0_0_0_2px_var(--bad)]!' : 'text-label')
            : st === 'heard' ? 'bg-[color-mix(in_oklab,var(--ok)_18%,var(--cell))] text-ok shadow-[inset_0_0_0_1.5px_var(--ok)]!'
              : st === 'wrong' ? 'bg-cell text-label shadow-[inset_0_0_0_2px_var(--bad)]!'
                : st === 'missed' ? 'bg-cell text-label3 outline-dashed outline-[1.5px] -outline-offset-[1.5px] outline-label3-graphic'
                  : st === 'now' ? (playback ? 'bg-tint text-on-tint' : 'bg-cell text-label shadow-[inset_0_0_0_2.5px_var(--tint)]!')
                    : st === 'free' ? 'bg-cell2 text-label2' : st === 'played' ? 'bg-cell text-label2'
                      : onTint ? 'bg-tint text-on-tint' : 'bg-cell text-label';
        const heatBg = r !== undefined && r >= WEAK ? { background: `color-mix(in oklab, var(--ok) ${Math.round(r * 30)}%, var(--cell))` } : {};
        return (
          <span key={i} className={`absolute -translate-x-1/2 -translate-y-1/2 ${st === 'wrong' ? 'z-1' : ''}`} style={{ left: `${x(n.t)}%`, top: y(n.s), opacity: outside ? 0.38 : 1 }}>
            <span className={`num grid place-items-center rounded-full font-bold leading-none ${TXT[size]} ${look} ${L?.fresh && st === 'heard' ? 'rf-heard' : ''} ${st === 'now' && !playback ? 'scale-110' : ''}`}
              style={{ minWidth: chipWidth(n.f, chip), height: chip, paddingInline: two ? 3 : 0, ...heatBg }}>{n.f}</span>
          </span>
        );
      })}
      <WrongBadges notes={notes} live={live} lg={size === 'lg'} staff={{ gap, chip, y0: y(0), slots, pre }} />
      {err && (
        <span className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-cell font-bold text-bad outline-dashed outline-2 -outline-offset-2 outline-bad" style={{ left: `${x(err.t)}%`, top: y(err.s), width: chip, height: chip }} aria-hidden>?</span>
      )}
      {/* loop handles: 44px hit areas, drawn as grips on the region edges */}
      {loop && !bare && (['start', 'end'] as const).map((k) => (
        <button key={k} aria-label={`Loop ${k}, ${k === 'start' ? 'bar ' + (loop[0] / bar + 1) : 'end of bar ' + loop[1] / bar}`} className="rf-grip absolute z-10 grid w-11 -translate-x-1/2 place-items-center" style={{ left: `${xl(k === 'start' ? loop[0] : loop[1])}%`, top: top - gap * 0.75, height: gap * 6.5 }}>
          <span className="h-12 w-2 rounded-full bg-tint shadow-[0_0_0_2px_var(--cell)]" />
        </button>
      ))}
    </div>
  );
  return (
    <div className={`relative flex ${className}`} role="img" aria-label={label ?? 'Tab'}>
      {gutter > 0 && (
        <div className="relative shrink-0" style={{ width: gutter, height: h }} aria-hidden>
          {STRINGS.map((n, s) => <span key={s} className={`num absolute left-0 -translate-y-1/2 font-semibold ${size === 'lg' ? 'text-callout' : 'text-footnote'} ${onTint ? 'text-on-tint/75' : 'text-label2'}`} style={{ top: y(s) }}>{n}</span>)}
        </div>
      )}
      <div data-window={view ? '' : undefined} className={`relative min-w-0 flex-1 ${view ? 'overflow-hidden' : ''} ${fade ? (from > 0 ? 'rf-fade-x' : 'rf-from-start') : ''}`} style={{ height: h }}>{track}</div>
    </div>
  );
}
/** Fretboard + hand position, tab orientation (high e on top, so a dot sits on the same row as its tab line). */
export function Fretboard({ from: lo, to: hi, pos, now, next = [], wrong, twins = [], size = 'md', fingers = true, fill }: {
  from: number; to: number; pos?: [number, number]; now?: { s: number; f: number; finger?: number }; next?: { s: number; f: number; finger?: number }[];
  wrong?: { played: { s: number; f: number }; right: { s: number; f: number }; finger: number }; twins?: { s: number; f: number }[]; size?: Size; fingers?: boolean; fill?: boolean;
}) {
  // A wrong fret past either end widens the board to reach it, so the arrow starts at the note that was heard.
  const played = wrong?.played.f || lo;
  const from = Math.min(lo, played), to = Math.max(hi, played);
  const [ref, w, ph] = useWidth<HTMLDivElement>();
  const base = size === 'lg' ? 34 : size === 'md' ? 26 : 22;
  // fill: grow the string spacing into the panel's height (desktop), capped so dots stay finger-sized
  const gap = fill && ph ? Math.max(base, Math.min(48, (ph - 58) / 5.42)) : base;
  // Fret 0 is the open string, left of the nut: the first space on the board is fret 1.
  const first = Math.max(from, 1), nut = first === 1;
  const reach = gap * 0.42, openW = Math.max(30, 2 * reach + 10); // the open-string dot clears the nut at every size
  const padL = openW, padR = 8, top = fingers && pos ? 30 : 12;
  const numY = Math.max(22, reach + 16); // fret numbers clear a dot on the low E string
  const h = top + gap * 5 + numY + 12;
  const nF = to - first + 1;
  const fw = (w - padL - padR) / nF;
  // A board widened to a far fret has narrow frets: the dots shrink to fit, and lose a number too big for them.
  const r = Math.max(4, Math.min(reach, fw * 0.46));
  const digits = r >= 8;
  const fx = (f: number) => (f === 0 ? padL - openW / 2 - 1 : padL + (f - first + 0.5) * fw);
  const lx = (k: number) => padL + k * fw; // fret wire k (0 = left edge of window)
  const sy = (s: number) => top + s * gap;
  const uid = size + from;
  const arrow = wrong ? (() => {
    const x1 = fx(wrong.played.f), y1 = sy(wrong.played.s), x2 = fx(wrong.right.f), y2 = sy(wrong.right.s);
    const d = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / d, uy = (y2 - y1) / d;
    return { sx: x1 + ux * (r + 2), sy: y1 + uy * (r + 2) - 0, ex: x2 - ux * (r + 7), ey: y2 - uy * (r + 7), cx: (x1 + x2) / 2, cy: Math.min(y1, y2) - gap * 0.9 };
  })() : null;
  return (
    <div ref={ref} className={`w-full ${fill ? 'flex h-full min-h-0 items-center' : ''}`}>
      {w > 0 && (
        // Keyed by how far it widened, so each new scale fades in.
        <svg key={`${lo - from}+${to - hi}`} width={w} height={h} className="rf-board block overflow-visible" aria-hidden>
          {wrong && <defs><marker id={`rfa${uid}`} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.6" markerHeight="3.6" orient="auto"><path d="M1 1 L9 5 L1 9 Z" fill="var(--bad)" /></marker></defs>}
          {/* hand position: the four frets one hand covers, finger numbers over them */}
          {pos && <rect x={lx(pos[0] - first)} y={sy(0) - gap * 0.55} width={fw * (pos[1] - pos[0] + 1)} height={gap * 6.1} rx={12} fill="color-mix(in oklab, var(--tint) 10%, transparent)" stroke="color-mix(in oklab, var(--tint) 40%, transparent)" strokeWidth={1.5} />}
          {pos && fingers && Array.from({ length: pos[1] - pos[0] + 1 }, (_, k) => (
            <text key={k} x={fx(pos[0] + k)} y={12} textAnchor="middle" dy="0.35em" fill="var(--tint-text)" fontWeight={700} style={{ fontSize: 'var(--text-footnote)' }}>{k + 1}</text>
          ))}
          {/* inlays */}
          {[3, 5, 7, 9, 12, 15].filter((f) => f >= first && f <= to).map((f) => (
            f === 12 ? <g key={f}><circle cx={fx(f)} cy={sy(1.5)} r={5} fill="var(--cell2)" /><circle cx={fx(f)} cy={sy(3.5)} r={5} fill="var(--cell2)" /></g>
              : <circle key={f} cx={fx(f)} cy={sy(2.5)} r={6} fill="var(--cell2)" />
          ))}
          {/* frets */}
          {Array.from({ length: nF + 1 }, (_, k) => <line key={k} x1={lx(k)} x2={lx(k)} y1={sy(0)} y2={sy(5)} stroke="var(--label3-graphic)" strokeWidth={k === 0 && nut ? 5 : 1.5} />)}
          {/* strings, thicker toward low E */}
          {STRINGS.map((_, s) => <line key={s} x1={4} x2={w - padR} y1={sy(s)} y2={sy(s)} stroke="var(--label2)" strokeWidth={0.8 + s * 0.35} />)}
          {/* fret numbers under the board */}
          {Array.from({ length: nF }, (_, k) => first + k).filter((f) => (f === first || [3, 5, 7, 9, 12, 15].includes(f))).map((f) => (
            <text key={f} x={fx(f)} y={sy(5) + numY} textAnchor="middle" fill="var(--label2)" className="num" style={{ fontSize: 'var(--text-footnote)' }}>{f}</text>
          ))}
          {/* same pitch elsewhere: what the mic would also accept */}
          {twins.filter((p) => p.f >= from && p.f <= to).map((p, i) => <circle key={`t${i}`} cx={fx(p.f)} cy={sy(p.s)} r={r * 0.72} fill="none" stroke="var(--label3-graphic)" strokeWidth={1.5} strokeDasharray="3 3" />)}
          {next.map((p, i) => (
            <g key={`n${i}`} opacity={i === 0 ? 0.85 : 0.5}>
              <circle cx={fx(p.f)} cy={sy(p.s)} r={r} fill="var(--cell)" stroke="var(--tint)" strokeWidth={2} />
              {digits && p.finger !== undefined && <text x={fx(p.f)} y={sy(p.s)} dy="0.35em" textAnchor="middle" fill="var(--tint-text)" fontWeight={700} style={{ fontSize: 'var(--text-footnote)' }}>{p.finger}</text>}
            </g>
          ))}
          {now && (
            <g className="rf-dot">
              <circle cx={fx(now.f)} cy={sy(now.s)} r={r + 1} fill="var(--tint)" />
              {digits && now.finger !== undefined && <text x={fx(now.f)} y={sy(now.s)} dy="0.35em" textAnchor="middle" fill="var(--on-tint)" fontWeight={700} style={{ fontSize: size === 'lg' ? 'var(--text-callout)' : 'var(--text-footnote)' }}>{now.finger}</text>}
            </g>
          )}
          {wrong && arrow && (
            <g>
              <circle cx={fx(wrong.right.f)} cy={sy(wrong.right.s)} r={r} fill="var(--cell)" stroke="var(--tint)" strokeWidth={2} strokeDasharray="4 3" />
              {digits && <text x={fx(wrong.right.f)} y={sy(wrong.right.s)} dy="0.35em" textAnchor="middle" fill="var(--tint-text)" fontWeight={700} style={{ fontSize: 'var(--text-footnote)' }}>{wrong.finger}</text>}
              <path d={`M${arrow.sx} ${arrow.sy} Q${arrow.cx} ${arrow.cy} ${arrow.ex} ${arrow.ey}`} fill="none" stroke="var(--bad)" strokeWidth={2.6} strokeLinecap="round" markerEnd={`url(#rfa${uid})`} />
              <circle cx={fx(wrong.played.f)} cy={sy(wrong.played.s)} r={r} fill="var(--bad)" className="fx-shake" />
              {digits && <text x={fx(wrong.played.f)} y={sy(wrong.played.s)} dy="0.35em" textAnchor="middle" fill="var(--on-tint)" fontWeight={700} style={{ fontSize: 'var(--text-footnote)' }}>{wrong.played.f === 0 ? 0 : wrong.finger || ''}</text>}
            </g>
          )}
        </svg>
      )}
      {w === 0 && <div style={{ height: h }} />}
    </div>
  );
}
