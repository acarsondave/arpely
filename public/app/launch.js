// Runs before the first paint, as a blocking classic script: the module bundle is deferred, so
// without this a user who picked Light on a dark-mode device would see a dark flash on every launch.
// A file, not inline, because the CSP allows no inline script. Keep in step with src/app/theme.ts.
(function () {
  var root = document.documentElement;
  // The launch screen covers the page until the app is up. If the app's module script fails to load, or throws before
  // the app starts to render (module evaluation, a missing #root), it would stay up for good, so the served intro in
  // index.html takes its place. Only after a wait, counted from the page's load: a browser extension's script can throw on a
  // page whose app is about to start, and the intro would flash. From render on, the crash screen owns errors.
  var WAIT_MS = 4000;
  var failed = false;
  function giveUp() {
    // Counts only until the app starts (data-app, main.tsx), so a slow start still takes the page back.
    setTimeout(function () { root.classList.add('no-app'); }, WAIT_MS);
  }
  window.addEventListener('error', function (e) {
    var t = e.target;
    // Only our own code: a third-party script's error ("Script error." has no filename) isn't a dead app.
    var early = t === window && !root.hasAttribute('data-app') && !!e.filename && e.filename.indexOf(location.origin + '/') === 0;
    if (!early && !(t && t.tagName === 'SCRIPT' && t.type === 'module')) return;
    if (failed) return;
    failed = true;
    if (document.readyState === 'complete') giveUp();
    else window.addEventListener('load', giveUp);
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
