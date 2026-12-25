import { memo, useLayoutEffect, useRef } from 'react';
import { motionTiming, useReducedMotion } from '../ui/media';
import { glide, useCents, type Dial } from './dial';
import { IN_TUNE } from './tuning';

const SIZE = 400;
const HEIGHT = SIZE * 0.64;
const BOX = `0 0 ${SIZE} ${HEIGHT}`;
const CX = SIZE / 2;
const CY = SIZE * 0.585;
const R = SIZE * 0.4;
const SW = SIZE * 0.045;

const clamp = (cents: number) => Math.max(-50, Math.min(50, cents));
/** The arc is 140° wide for ±50 cents, 0 up. */
const degrees = (cents: number) => (cents / 50) * 70;
const pt = (cents: number, rad: number) => {
  const a = (degrees(cents) * Math.PI) / 180;
  return [CX + rad * Math.sin(a), CY - rad * Math.cos(a)] as const;
};
const arc = (a: number, b: number) => {
  const [x1, y1] = pt(a, R);
  const [x2, y2] = pt(b, R);
  return `M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}`;
};

/** Everything that stands still: the arc, its green zone, the ticks and ♭ / 0 / ♯. */
const Face = memo(function Face({ blank, inTune }: { blank: boolean; inTune: boolean }) {
  return (
    <svg viewBox={BOX} width="100%" overflow="visible" aria-hidden>
      <path d={arc(-50, 50)} fill="none" stroke="var(--cell2)" strokeWidth={SW} strokeLinecap="round" />
      {/* Steady in the band: the green zone blooms, so "in tune" reads from across the room. */}
      <path d={arc(-IN_TUNE * 2, IN_TUNE * 2)} fill="none" stroke="var(--ok)" strokeWidth={SW * 2.2} strokeLinecap="round" opacity={inTune ? 0.18 : 0} className="transition-opacity duration-(--dur-base) ease-(--ease-out)" />
      <path d={arc(-IN_TUNE, IN_TUNE)} fill="none" stroke="var(--ok)" strokeWidth={SW} opacity={blank ? 0.35 : 0.9} />
      {/* A tick every 5 cents, longer every 25: a scale you read by eye, like a hardware tuner. */}
      {Array.from({ length: 21 }, (_, k) => k * 5 - 50).map((v) => {
        const major = v % 25 === 0;
        const [x1, y1] = pt(v, R + SIZE * 0.045);
        const [x2, y2] = pt(v, R + SIZE * (major ? 0.085 : 0.065));
        return <line key={v} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--label3-graphic)" strokeWidth={v === 0 ? 3 : major ? 1.8 : 1.2} strokeLinecap="round" opacity={major ? 1 : 0.8} />;
      })}
      {[-50, 0, 50].map((v) => {
        const [x, y] = pt(v, R + SIZE * 0.125);
        return (
          // A compact phone's gauge is as narrow as 152px, where 4% of it is a 6px letter: there the scale's
          // letters get a size of their own (the svg lets ♭ and ♯ bleed into the stage's padding).
          <text key={v} x={x} y={y} dominantBaseline="central" textAnchor="middle" fontSize={SIZE * 0.04} fill="var(--label2)" fontWeight={600} className="compact-phone:text-(length:--gauge-mark-compact)">
            {v === -50 ? '♭' : v === 50 ? '♯' : '0'}
          </text>
        );
      })}
    </svg>
  );
});

/** The chevrons sit this share of the way from the needle back to 0. */
const CHEVRONS = [0.38, 0.68];
const K = SIZE * 0.018;
/** Drawn at 0, pointing sharp; turned about the hub to its place. */
const CHEVRON = `M${CX - K} ${CY - R - K} L${CX + K} ${CY - R} L${CX - K} ${CY - R + K}`;
/** Each moving part is a layer of its own over the whole face, turned about the hub: moving it repaints nothing. */
const LAYER = { viewBox: BOX, width: '100%', overflow: 'visible', className: 'tuner-needle absolute inset-0', style: { transformOrigin: `50% ${(100 * CY) / HEIGHT}%` } };

/** The needle and the chevrons that lead it home. They move themselves, once a frame, so a reading draws nothing else. */
const Needle = memo(function Needle({ dial, inTune, chevrons }: { dial: Dial; inTune: boolean; chevrons: boolean }) {
  const parts = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  useLayoutEffect(() => {
    const settle = motionTiming('--dur-fast').duration;
    let at = clamp(dial.at);
    let last = 0;
    let frame = 0;
    const [needle, ...lead] = parts.current?.querySelectorAll('svg') ?? [];
    const draw = () => {
      if (needle) needle.style.transform = `rotate(${degrees(at)}deg)`;
      lead.forEach((mark, i) => (mark.style.transform = `rotate(${degrees(at * (1 - (CHEVRONS[i] ?? 0)))}deg) scaleX(${at < 0 ? 1 : -1})`));
    };
    const tick = (now: number) => {
      const to = clamp(dial.at);
      at = still ? to : glide(at, to, now - last, settle);
      last = now;
      draw();
      frame = at === to ? 0 : requestAnimationFrame(tick);
    };
    draw();
    const stop = dial.subscribe(() => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    });
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, [dial, still]);
  const col = inTune ? 'var(--ok)' : 'var(--tint)';
  return (
    <div ref={parts} aria-hidden>
      <svg {...LAYER}>
        <line x1={CX} y1={CY} x2={CX} y2={CY - R * 0.92} stroke={col} strokeWidth={SIZE * 0.014} strokeLinecap="round" />
        <circle cx={CX} cy={CY} r={SIZE * 0.03} fill={col} />
      </svg>
      {CHEVRONS.map((f) => (
        <svg key={f} {...LAYER} opacity={chevrons ? 1 : 0}>
          <path d={CHEVRON} fill="none" stroke="var(--tint)" strokeWidth={SIZE * 0.012} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ))}
    </div>
  );
});

/** 140° arc, 0 up, ♭ / 0 / ♯ labels, chevrons pointing the way the pitch must travel. `blank`: no needle. */
export function Gauge({ dial, blank, band, steady }: { dial: Dial; blank: boolean; band: boolean; steady: boolean }) {
  const cents = useCents(dial);
  // Green only once steady: a needle swinging through 0 stays tint. In the band the chevrons go, so it reads "nearly".
  const inTune = !blank && steady;
  const label = blank ? 'No single pitch' : `${Math.abs(cents)} cents ${inTune || band ? 'in tune' : cents < 0 ? 'flat, tune up' : 'sharp, tune down'}`;
  return (
    <div className="relative" role="img" aria-label={label}>
      <Face blank={blank} inTune={inTune} />
      {!blank && <Needle dial={dial} inTune={inTune} chevrons={!band && !inTune} />}
    </div>
  );
}
