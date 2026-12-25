#!/usr/bin/env node
// Can this deploy be installed as an app? A phone saves a plain bookmark, not an app, when the manifest
// or its icons don't load, and nothing else in the app would notice. Run against a served build:
//   node scripts/verify-install.mjs https://arpely.example.com/
// Exits 1 with every failed check listed.

const base = new URL(process.argv[2] ?? 'http://localhost:4173/');
const failures = [];
const check = (ok, what) => {
  if (!ok) failures.push(what);
  return ok;
};

/** Same-origin only, no redirects, 15 s each: a hung server must not stall the deploy. */
async function get(path, accept) {
  const url = new URL(path, base);
  if (url.origin !== base.origin) return { url, status: 0, type: `another origin (${url.origin})`, body: null };
  try {
    const res = await fetch(url, { redirect: 'manual', headers: accept ? { accept } : {}, signal: AbortSignal.timeout(15000) });
    return { url, status: res.status, type: res.headers.get('content-type') ?? '', body: res };
  } catch (e) {
    return { url, status: 0, type: `no answer (${e.name})`, body: null };
  }
}
/** A link's href, whatever order its attributes come in. */
const linkHref = (html, rel) => {
  const tag = html.match(new RegExp(`<link\\b[^>]*\\brel="${rel}"[^>]*>`))?.[0];
  return tag && /\bhref="([^"]+)"/.exec(tag)?.[1];
};

const page = await get('/', 'text/html');
const html = page.status === 200 ? await page.body.text() : '';
check(page.status === 200, `the app page / answers ${page.status}`);
const manifestHref = linkHref(html, 'manifest');
const touchHref = linkHref(html, 'apple-touch-icon');
check(!!manifestHref, 'the page links a manifest');
check(!!touchHref, 'the page links an apple-touch-icon');
check(html.includes('name="apple-mobile-web-app-capable" content="yes"'), 'the page has apple-mobile-web-app-capable');

if (manifestHref) {
  const m = await get(manifestHref);
  check(m.status === 200, `${manifestHref} answers ${m.status}`);
  check(/application\/(manifest\+)?json/.test(m.type), `${manifestHref} is served as ${m.type || 'nothing'}`);
  let manifest = null;
  try {
    manifest = m.status === 200 ? await m.body.json() : null;
  } catch {
    check(false, `${manifestHref} is not JSON`);
  }
  if (manifest) {
    check(manifest.display === 'standalone', `display is ${manifest.display}, not standalone`);
    const start = new URL(manifest.start_url ?? '.', m.url);
    const scope = new URL(manifest.scope ?? '.', m.url);
    check(start.origin === base.origin && start.pathname === '/', `start_url resolves to ${start.pathname}, not Today`);
    check(start.href.startsWith(scope.href), `start_url ${start.pathname} is outside scope ${scope.pathname}`);
    const icons = manifest.icons ?? [];
    check(icons.some((i) => i.sizes === '192x192') && icons.some((i) => i.sizes === '512x512'), 'the manifest lists 192 and 512 icons');
    for (const icon of icons) {
      const r = await get(new URL(icon.src, m.url).href);
      check(r.status === 200 && r.type.startsWith('image/'), `icon ${icon.src} answers ${r.status} ${r.type}`);
    }
  }
}
if (touchHref) {
  const r = await get(touchHref);
  check(r.status === 200 && r.type.startsWith('image/'), `${touchHref} answers ${r.status} ${r.type}`);
}
const sw = await get('/sw.js');
check(sw.status === 200 && /javascript/.test(sw.type), `/sw.js answers ${sw.status} ${sw.type}`);

if (failures.length) {
  console.error(`verify-install: ${base.origin} can't be installed as an app:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`verify-install ok: ${base.origin} serves the manifest, icons and service worker an install needs`);
