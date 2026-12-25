/*
 * The launch screen in index.html covers the page from its first paint, before the bundle lands. It goes once
 * the first screen is really up: the app has committed, no Covering (storage answering, a lazy screen) still holds it,
 * and, once the mark is showing, that screen's stills are in, so the screen and its pictures arrive as one. A
 * still slower than ART_CAP hands over to the screen's own placeholder instead of keeping the launch screen up. A load
 * fast enough to beat the mark's hold-wait never shows it at all.
 */

const ART_CAP = 2000;
/** Coverings up now (installEntry.tsx): each one is still a blank wait, so the launch screen stays over it. */
let holds = 0;
let ready = false;
let frame = 0;

/** Keeps the launch screen up while a full-screen wait is showing. Returns the release; call it once. */
export function holdBoot(): () => void {
  holds++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds--;
    settle();
  };
}

/** The app's first commit (main.tsx). */
export function bootReady() {
  // StrictMode runs this effect twice; one listener is enough.
  if (!ready) document.addEventListener('visibilitychange', hidden);
  ready = true;
  settle();
}

/** A frame queued just before the tab hid would run, and fade, on return: settle again for the hidden tab. */
function hidden() {
  if (!document.hidden || !frame) return;
  cancelAnimationFrame(frame);
  frame = 0;
  settle();
}

function settle() {
  if (!ready || holds > 0 || frame || !document.getElementById('boot')) return;
  // A background tab runs no frames: the screen is ready, so it's there the moment the tab shows.
  if (document.hidden) return gone();
  // A frame later: a Covering that swaps for another in one commit releases before the next one holds.
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (holds > 0) return;
    // Up before the mark showed (a fast load): go now, and let the screen's own placeholders bring its stills in.
    if (!markShown()) return gone();
    // A failed art check must not keep the cover up: the app is ready under it.
    void Promise.resolve()
      .then(artIn)
      .catch((e: unknown) => console.error('launch screen: art check failed', e))
      .finally(() => {
        if (holds === 0) dismiss();
      });
  });
}

/** A picture on the first screen whose still isn't in yet. Offscreen and hidden ones don't hold the cover. */
const loadingArt = () =>
  // No :has: an older browser would throw on it, and then never lift the cover.
  [...document.querySelectorAll('#root [data-art-group] img[data-art="loading"]')].some((img) => {
    const group = img.closest('[data-art-group]');
    return !!group && onScreen(group);
  });

/**
 * The group, not its still: a still waiting to arrive is hidden under its placeholder (arrival.css). A group with no
 * set width measures 0x0 until its picture's header lands, so size alone can't say offscreen; no client rects can.
 */
function onScreen(group: Element) {
  if (!group.getClientRects().length) return false;
  const box = group.getBoundingClientRect();
  if (box.bottom < 0 || box.top >= innerHeight || box.right < 0 || box.left >= innerWidth) return false;
  // Safari before 17.4 has no checkVisibility; the client-rects test already rules out display: none.
  return 'checkVisibility' in group ? group.checkVisibility({ visibilityProperty: true }) : true;
}

/** One wait at a time: a Covering that comes and goes mid-wait settles again and joins it. */
let waiting: Promise<void> | null = null;

function artIn() {
  const root = document.getElementById('root');
  if (!root || !loadingArt()) return Promise.resolve();
  cover(root);
  return (waiting ??= new Promise<void>((done) => {
    let check = 0;
    const finish = () => {
      watch.disconnect();
      clearTimeout(cap);
      cancelAnimationFrame(check);
      waiting = null;
      done();
    };
    const recheck = () => {
      check = 0;
      if (!loadingArt()) finish();
    };
    // Commits come in bursts while the screen mounts: measure at most once a frame, not once per batch. A hidden tab
    // runs no frames, so it measures at once rather than sitting out the cap.
    const watch = new MutationObserver(() => {
      if (!document.hidden) check ||= requestAnimationFrame(recheck);
      else {
        cancelAnimationFrame(check);
        recheck();
      }
    });
    watch.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-art'] });
    const cap = setTimeout(finish, ART_CAP);
  }));
}

/** Set while the screen is drawn under the cover, so keyboard and screen-reader users wait for it with everyone else. */
let covered: { root: HTMLElement; focus: Element | null } | null = null;

function cover(root: HTMLElement) {
  if (covered || root.inert) return;
  covered = { root, focus: document.activeElement };
  root.inert = true;
  root.setAttribute('aria-busy', 'true');
}

/** The cover is off: give the screen back, and the focus a first-screen control took before it went inert. */
function gone() {
  document.getElementById('boot')?.remove();
  document.removeEventListener('visibilitychange', hidden);
  if (!covered) return;
  const { root, focus } = covered;
  covered = null;
  root.inert = false;
  root.removeAttribute('aria-busy');
  const lost = !document.activeElement || document.activeElement === document.body;
  if (lost && focus instanceof HTMLElement && root.contains(focus)) focus.focus();
}

/** Past its hold-wait the mark has started to show; before it, only the canvas is up. */
function markShown() {
  const art = document.querySelector('#boot .boot-art');
  return !!art && getComputedStyle(art).opacity !== '0';
}

function dismiss() {
  const boot = document.getElementById('boot');
  if (!boot) return;
  // Hidden meanwhile: the screen is ready, so it's there the moment the tab shows, without a fade on return.
  if (document.hidden) return gone();
  boot.classList.add('is-out');
  boot.addEventListener('transitionend', gone, { once: true });
  // A tab hidden mid-fade may never finish the transition.
  setTimeout(gone, 400);
}
