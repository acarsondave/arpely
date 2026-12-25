/** Overlays currently holding the app inert. */
let holders = 0;

type InertTarget = Pick<Element, 'setAttribute' | 'removeAttribute'>;

/**
 * Makes the app behind an overlay inert: no Tab stop, click or screen-reader access, which is what
 * aria-modal promises. Counted, so closing a nested overlay leaves the app inert for the one beneath.
 * Returns the release; call it once.
 */
export function holdInert(app: InertTarget | null): () => void {
  holders++;
  app?.setAttribute('inert', '');
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders--;
    if (holders === 0) app?.removeAttribute('inert');
  };
}
