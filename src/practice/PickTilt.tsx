import { HALVES, type Half } from './picking';

/** The string seen from above with the pick's edge on it, as the player sees it: along the string, or turned across it. */
export function Tilt({ half, size }: { half: Half; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M1 12H23" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
      <ellipse cx="12" cy="12" rx="9" ry="3" fill="currentColor" transform={half === 'Angled' ? 'rotate(-35 12 12)' : undefined} />
    </svg>
  );
}

/**
 * How to hold the pick through the take: each half over a bar that fills as it's played, so it reads as what comes when
 * and not as a switch; only the half being played has colour. `now` null is a preview, with nothing played. `done` is how much of each half is behind, 0 to 1.
 */
export function PickTilt({ now, done, big = false }: { now: Half | null; done?: Record<Half, number>; big?: boolean }) {
  return (
    <ol className={`flex w-full gap-2 ${big ? 'text-title2' : 'text-title3'}`} aria-label="Pick flat for the first half, then angled">
      {HALVES.map((half) => (
        <li key={half} aria-current={half === now ? 'step' : undefined} className={`flex flex-1 flex-col gap-2 font-semibold ${now && half !== now ? 'text-label2' : 'text-label'}`}>
          <span className="flex items-center justify-center gap-2.5">
            <span className={half === now ? 'text-tint' : undefined}>
              <Tilt half={half} size={big ? 44 : 32} />
            </span>
            {half} pick
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-cell2" aria-hidden>
            <span className={`block h-full origin-left rounded-full ${half === now ? 'bg-tint' : 'bg-label3-graphic'}`} style={{ transform: `scaleX(${done?.[half] ?? 0})` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}
