// Runs before the first paint, as a blocking classic script: the module bundle is deferred, so
// without this a user who picked Light on a dark-mode device would see a dark flash on every launch.
// A file, not inline, because the CSP allows no inline script. Keep in step with src/app/theme.ts.
(function () {
  var root = document.documentElement;
  // The launch screen covers the page until the app is up. If the app's module script fails to load, or throws before
  // the app starts to render (module evaluation, a missing #root), the page loads itself again: for a minute or two
  // after a release, the new page can be served before its script. Only after a wait, counted from the page's load: a
  // browser extension's script can throw on a page whose app is about to start. After TRIES it stops and says so, with a
  // key to try again. From render on, the crash screen owns errors.
  var WAIT_MS = 4000;
  // Three minutes of these.
  var AGAIN_MS = 10000;
  var TRIES = 18;
  // For this tab, so that it outlives the reload and the tries come to an end.
  var KEY = 'arpely.loads';
  var failed = false;
  var leaving = false;
  function started() {
    return root.hasAttribute('data-app');
  }
  /** The line and its key (index.html), which is a link to this page. Forgets the tries, so the next load has them all. */
  function stop() {
    forget();
    // Counts only until the app starts (data-app, main.tsx), so a slow start still takes the page back.
    root.classList.add('no-app');
  }
  function forget() {
    try {
      sessionStorage.removeItem(KEY);
    } catch (e) {
      // Storage blocked: nothing was counted.
    }
  }
  function retry() {
    var tries = TRIES;
    try {
      tries = Number(sessionStorage.getItem(KEY));
      sessionStorage.setItem(KEY, tries + 1);
    } catch (e) {
      // Storage blocked or full: uncounted tries would never end.
      tries = TRIES;
    }
    setTimeout(function () {
      if (started()) return;
      if (tries >= TRIES) return stop();
      leaving = true;
      location.reload();
    }, tries && tries < TRIES ? AGAIN_MS : WAIT_MS);
  }
  // However late the app came up, the next release gets all its tries. Not when it comes up while this script's own
  // reload is under way: forgetting the count then would let the page load itself for ever.
  window.addEventListener('pagehide', function () {
    if (started() && !leaving) forget();
  });
  window.addEventListener('error', function (e) {
    var t = e.target;
    // Only our own code: a third-party script's error ("Script error." has no filename) isn't a dead app.
    var early = t === window && !started() && !!e.filename && e.filename.indexOf(location.origin + '/') === 0;
    if (!early && !(t && t.tagName === 'SCRIPT' && t.type === 'module' && t.src.indexOf(location.origin + '/') === 0)) return;
    if (failed) return;
    failed = true;
    if (document.readyState === 'complete') retry();
    else window.addEventListener('load', retry);
  }, true);
  var choice = null;
  try {
    choice = localStorage.getItem('arpely.theme');
  } catch (e) {
    // Storage blocked: nothing was saved, so the OS setting applies.
  }
  if (choice !== 'light' && choice !== 'dark') return;
  root.classList.add(choice);
  var metas = document.querySelectorAll('meta[name="theme-color"]');
  for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', metas[i].getAttribute('data-' + choice));
})();
