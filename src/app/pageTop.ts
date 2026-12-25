import { useEffect, useRef } from 'react';

/** A new page starts at its top, like a page load would. The first one is there already, and scrolling it would force a
 *  layout inside the launch's longest task. */
export function useNewPageAtTop(pathname: string) {
  const at = useRef(pathname);
  useEffect(() => {
    if (at.current === pathname) return;
    at.current = pathname;
    document.querySelector('main')?.scrollTo(0, 0);
  }, [pathname]);
}
