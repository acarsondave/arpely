type LiveMeterProps = {
  /** Input level 0-1 (levelOf in audio/analysis.ts), or null while no input is running. */
  level: number | null;
  bars?: number;
  /** Bar height in px: the meter is drawn at a few fixed sizes, so this is layout, not a token. */
  height?: number;
  /** Bar width and gap in px, for the larger meters onboarding draws. */
  barWidth?: number;
  gap?: number;
  /** `ok` lights every bar green: the meter's job is done (setup's heard-enough state). `neutral` draws lit bars in the label3 graphic tone (drills). */
  tone?: 'level' | 'ok' | 'neutral';
  /** `status` is the small always-on meter (sidebar, mic menu); `live` the larger setup and drill meters. */
  kind?: keyof typeof SHAPES;
  unlit?: string; // Unlit bars: cell2, or a graphic tone on a cell surface so the meter's shape still shows.
  spread?: boolean; // Spread the bars across the width they're given, as a side card's meter does.
};

/** Bar geometry in px. */
const BAR_WIDTH = 3;
const GAP = 2;

/**
 * Bar shape per meter kind: the large setup meters
 * go bad on the last two bars; the small status meters in the sidebar and mic menu
 * band wider and start taller, so a few bars still read as a level.
 */
const SHAPES = {
  live: { bad: 2, tint: 5, floor: 0.3 },
  status: { bad: 3, tint: 6, floor: 0.35 },
} as const;

/** Green, then tint near the top, bad at the top (clipping). */
function barColor(i: number, bars: number, shape: (typeof SHAPES)[keyof typeof SHAPES]) {
  if (i >= bars - shape.bad) return 'var(--bad)';
  if (i >= bars - shape.tint) return 'var(--tint)';
  return 'var(--ok)';
}

/**
 * Input level as rising bars. Decorative: the state it shows is announced by the control that owns it
 * (and SrLive), so assistive tech never hears a stream of levels.
 */
export function LiveMeter({ level, bars = 8, height = 14, barWidth = BAR_WIDTH, gap = GAP, tone = 'level', kind = 'live', spread = false, unlit = 'var(--cell2)' }: LiveMeterProps) {
  const lit = level === null ? 0 : Math.round(Math.min(1, Math.max(0, level)) * bars);
  const shape = SHAPES[kind];
  return (
    <div className={`flex items-end ${spread ? 'justify-between' : ''}`} style={{ gap, height }} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <span
          key={i}
          className="rounded-micro"
          style={{
            width: barWidth,
            height: Math.round(height * (shape.floor + ((1 - shape.floor) * i) / Math.max(1, bars - 1))),
            background: i >= lit ? unlit : tone === 'ok' ? 'var(--ok)' : tone === 'neutral' ? 'var(--label3-graphic)' : barColor(i, bars, shape),
          }}
        />
      ))}
    </div>
  );
}

/** Polite live region: what the motion shows, screen readers hear. */
export function SrLive({ children }: { children: string }) {
  return (
    <div role="status" aria-live="polite" className="sr-only">
      {children}
    </div>
  );
}
