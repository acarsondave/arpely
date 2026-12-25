// Runs before the first paint, as a blocking classic script: the module bundle is deferred, so
// without this a user who picked Light on a dark-mode device would see a dark flash on every launch.
// A file, not inline, because the CSP allows no inline script. Keep in step with src/app/theme.ts.
(function () {
  var root = document.documentElement;
  // A browser that runs this script runs the app, so the served intro in index.html (for crawlers and readers
  // without scripts) never paints for it: styles.css hides it under .js before the first frame.
  // If the app's module script fails to load, the intro comes back rather than leaving a blank page. Only the module
  // counts: a blocked third-party tag must not bring the intro back over a running app.
  root.classList.add('js');
  // A throw before the app starts to render (module evaluation, a missing #root) would leave the launch screen up
  // for good, so it goes the same way. From render on, the crash screen owns errors.
  window.addEventListener('error', function (e) {
    var t = e.target;
    // Only our own code: a third-party or extension script's error ("Script error." has no filename) isn't a dead app.
    var early = t === window && !root.hasAttribute('data-app') && !!e.filename && e.filename.indexOf(location.origin + '/') === 0;
    if (!early && !(t && t.tagName === 'SCRIPT' && t.type === 'module')) return;
    root.classList.remove('js');
    var boot = document.getElementById('boot');
    if (boot) boot.remove();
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
