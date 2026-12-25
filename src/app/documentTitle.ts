import { useEffect } from 'react';
import type { RouteId } from './paths';
import { ROUTE_META } from './routeMeta';

/** The tab title: the screen's search title where it has one, so a bookmark reads like the search result. */
export function useDocumentTitle(route: { id: RouteId; title: string } | null) {
  useEffect(() => {
    document.title = route ? (ROUTE_META[route.id]?.title ?? `${route.title} · Arpely`) : 'Not found · Arpely';
  }, [route]);
}
