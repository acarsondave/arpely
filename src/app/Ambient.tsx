import type { RouteId } from './paths';
import './ambient.css';

const STRINGS = ['e6', 'a5', 'd4', 'g3', 'b2', 'e1'] as const;
/** Overview screens only: an allow-list, so a new route opts in rather than inheriting art over its controls. */
const ART_ROUTES: ReadonlySet<RouteId> = new Set(['today', 'room', 'songs', 'progress', 'settings']);
/**
 * The lit ground behind every screen, static by design. Overview routes add the strings and the doodle
 * wallpaper; drills, the tuner, bare and immersive pages get the plain ground. The parent must be `relative isolate`.
 */
export function Ambient({ route, bare }: { route: { id: RouteId; immersive?: boolean } | null; bare?: boolean }) {
  const art = !bare && !!route && !route.immersive && ART_ROUTES.has(route.id);
  return (
    <div aria-hidden className="ambient">
      {art && (
        <>
          <div className="ambient-doodles" />
          <div className="ambient-rake">
            {STRINGS.map((s) => <i key={s} className={`ambient-string is-${s}`} />)}
          </div>
        </>
      )}
    </div>
  );
}
