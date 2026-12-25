import { writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_PATHS, type RouteId } from '../src/app/paths.ts';
import { ROUTE_META, type RouteMeta } from '../src/app/routeMeta.ts';
import { blocksOf } from '../src/settings/legalDate.ts';
import { CONTACT_DETAILS, LEGAL, PATH_PART, pathParts, runsOf, SUPPORT_EMAIL, type LegalId } from '../src/settings/legalText.ts';

// Search and link-preview metadata for the app, written into the build (vite.config.ts). Every page is the app,
// so each screen gets a copy of index.html with its own head; the Worker serves the copy for that path.
// docs/SEO.md covers the public build.

/** The one canonical host: every canonical, sitemap and JSON-LD URL is built on it, also on the preview. */
export const ORIGIN = 'https://arpely.com';

/** Where index.html takes the head and the intro; the dev server fills them the same way (vite.config.ts). */
const HEAD_MARKER = '<!-- seo:head -->';
const INTRO_MARKER = '<!-- seo:intro -->';

const NAME = 'Arpely';
/** The same words wherever Arpely is described: the intro in index.html, the manifest and the JSON-LD. */
const LINE = 'Arpely is a guitar practice app that listens. It hears what you play and tells you, on the chord, string or beat itself, whether it was right.';
const OG_IMAGE = `${ORIGIN}/og.png`;
const OG_ALT = 'Arpely: guitar practice that listens, with the Am and C chord shapes';

/** The install sheet's screenshots (manifest.webmanifest), also listed in the structured data. */
const SCREENSHOTS = ['/app/screenshots/phone.png', '/app/screenshots/desk.png'];

const urlOf = (id: RouteId) => ORIGIN + APP_PATHS[id];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** JSON inside a script element: `<` escaped so no string in it can close the element. */
const jsonLd = (data: object) => JSON.stringify(data).replace(/</g, '\\u003c');

/** Fails the build on metadata a search result would cut short, or that carries a contact detail, instead of shipping it. */
export function check(id: RouteId, meta: RouteMeta) {
  // The email and business address belong on /privacy, /terms and /contact only, never in a search snippet.
  const snippet = `${meta.title} ${meta.description}`.toLowerCase();
  const leak = CONTACT_DETAILS.find((d) => snippet.includes(d.toLowerCase()));
  const problems = [
    meta.title.length > 60 && `title is ${meta.title.length} characters (max 60)`,
    meta.description.length > 155 && `description is ${meta.description.length} characters (max 155)`,
    leak && `holds "${leak}"; contact details stay on the legal pages`,
  ].filter(Boolean);
  if (problems.length) throw new Error(`SEO metadata for ${id}: ${problems.join('; ')}`);
}

const ORGANIZATION = {
  '@type': 'Organization',
  '@id': `${ORIGIN}/#org`,
  name: NAME,
  url: `${ORIGIN}/`,
  logo: `${ORIGIN}/app/icons/icon-512.png`,
};

/** Structured data for the home page: what Arpely is, who makes it, and the site. No price: none is set. */
const STRUCTURED = {
  '@context': 'https://schema.org',
  '@graph': [
    ORGANIZATION,
    { '@type': 'WebSite', '@id': `${ORIGIN}/#site`, name: NAME, url: `${ORIGIN}/`, inLanguage: 'en', publisher: { '@id': `${ORIGIN}/#org` } },
    {
      '@type': 'WebApplication',
      '@id': `${ORIGIN}/#app`,
      name: NAME,
      url: `${ORIGIN}/`,
      description: LINE,
      applicationCategory: 'MusicApplication',
      applicationSubCategory: 'Guitar practice',
      operatingSystem: 'Web',
      browserRequirements: 'Requires JavaScript and a microphone. Works in current Chrome, Edge, Firefox and Safari.',
      inLanguage: 'en',
      image: OG_IMAGE,
      screenshot: SCREENSHOTS.map((src) => ORIGIN + src),
      featureList: ['Daily practice routines', 'Coached sessions', 'Guitar tuner', 'Chord-change drills', 'Strumming with a metronome', 'Practice progress and streaks'],
      publisher: { '@id': `${ORIGIN}/#org` },
    },
  ],
};

/**
 * The head for one screen. A screen people share (ROUTE_META) gets its own title, description and canonical;
 * the rest (settings, a drill) are the app's own state and stay out of search. `indexable` is the launch
 * switch (docs/SEO.md): off, every page carries noindex.
 */
export function headFor(id: RouteId, indexable: boolean): string {
  const meta = ROUTE_META[id];
  if (meta) check(id, meta);
  const title = meta?.title ?? NAME;
  const description = meta?.description ?? (ROUTE_META.today as RouteMeta).description;
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    (!indexable || !meta) && '<meta name="robots" content="noindex" />',
    meta && `<link rel="canonical" href="${urlOf(id)}" />`,
    meta && `<link rel="alternate" hreflang="en" href="${urlOf(id)}" />`,
    meta && `<link rel="alternate" hreflang="x-default" href="${urlOf(id)}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${NAME}" />`,
    '<meta property="og:locale" content="en_US" />',
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    meta && `<meta property="og:url" content="${urlOf(id)}" />`,
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    '<meta property="og:image:type" content="image/png" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${esc(OG_ALT)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE}" />`,
    `<meta name="twitter:image:alt" content="${esc(OG_ALT)}" />`,
    id === 'today' && `<script type="application/ld+json">${jsonLd(STRUCTURED)}</script>`,
  ]
    .filter(Boolean)
    .join('\n    ');
}

/** Each shared screen's heading and opening line in its served intro. The rest (Settings, a drill) are
 *  noindex app state and open on Today's. */
const OPENING: Partial<Record<RouteId, { h1: string; line: string }>> = {
  today: { h1: 'Arpely: guitar practice that listens', line: LINE },
  songs: {
    h1: 'Guitar songs with chord charts and strumming',
    line: 'Play a song along with its chord chart and strumming pattern while Arpely listens for each change and each strum, and tells you which ones landed.',
  },
  tuner: {
    h1: 'A guitar tuner that uses your microphone',
    line: 'Play a string and the tuner shows the note it hears and how many cents sharp or flat it is, right in your browser.',
  },
  progress: {
    h1: 'Your guitar practice, day by day',
    line: 'Every day you practised, your streak, the modules you finished and the recordings you made, kept in one place.',
  },
};

const ABOUT = [
  'Each day brings a short routine: chord changes, strumming with a metronome, single notes and songs, with a coach that talks you through it. A tuner, a practice streak and a history of what you played are built in.',
  'It runs in your browser, installs like an app and works offline. Listening happens on your device, and no account is needed.',
];

const P = 'mt-3 text-label2 wrap-break-word';
const pathHtml = (path: string) => pathParts(path).map((part) => `<span class="${PATH_PART}">${esc(part)}</span>`).join('<wbr>');
const inline = (text: string) =>
  runsOf(text)
    .map((r) => (r.bold ? `<strong class="font-semibold text-label">${esc(r.text)}</strong>` : r.mail ? `<a class="font-medium underline" href="mailto:${SUPPORT_EMAIL}">${esc(r.text)}</a>` : r.path ? pathHtml(r.text) : esc(r.text)))
    .join('');

/** A legal page in full: the served page is the page, for a reader or crawler without the app. */
function legalIntro(id: LegalId): string {
  const blocks = blocksOf(id).map((b) => {
    if (typeof b === 'string') return `<p class="${P}">${inline(b)}</p>`;
    const [tag, items] = 'ol' in b ? ['ol', b.ol] : ['ul', b.ul];
    return `<${tag} class="${P} ps-6 ${tag === 'ol' ? 'list-decimal' : 'list-disc'}">${items.map((i) => `<li class="mt-2">${inline(i)}</li>`).join('')}</${tag}>`;
  });
  return [`<h1 class="text-title1 font-semibold">${esc(LEGAL[id].title)}</h1>`, ...blocks].join('\n      ');
}

function introFor(id: RouteId): string {
  if (id in LEGAL) return legalIntro(id as LegalId);
  const { h1, line } = OPENING[id] ?? (OPENING.today as { h1: string; line: string });
  return [`<h1 class="text-title1 font-semibold">${esc(h1)}</h1>`, `<p class="mt-4 text-label2">${esc(line)}</p>`, ...ABOUT.map((p) => `<p class="${P}">${esc(p)}</p>`)].join('\n      ');
}

/** index.html with one screen's head and intro filled in. */
export function fillPage(template: string, id: RouteId, indexable: boolean): string {
  for (const marker of [HEAD_MARKER, INTRO_MARKER]) if (!template.includes(marker)) throw new Error(`SEO: index.html has no ${marker}`);
  return template.replace(HEAD_MARKER, () => headFor(id, indexable)).replace(INTRO_MARKER, () => introFor(id));
}

/** The house rule for public text: no em dashes, in anything the build serves as words. */
function noEmDash(files: Record<string, string>) {
  const bad = Object.entries(files).filter(([, body]) => body.includes('\u2014')).map(([url]) => url);
  if (bad.length) throw new Error(`SEO: an em dash in ${bad.join(', ')}`);
}

const shared = () => (Object.keys(ROUTE_META) as RouteId[]).map(urlOf);

/** AI crawlers named outright: a quotable answer in an assistant is a way people find Arpely. */
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended'];
/** Old /app addresses stay crawlable: their canonical moves search's links to the new address. */
const RULES = 'Allow: /\n';

const robots = () => `User-agent: *\n${RULES}\n${AI_BOTS.map((bot) => `User-agent: ${bot}\n${RULES}`).join('\n')}\nSitemap: ${ORIGIN}/sitemap.xml\n`;

const sitemap = () =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${shared()
    .map((u) => `  <url><loc>${u}</loc></url>`)
    .join('\n')}\n</urlset>\n`;

/** llms.txt (llmstxt.org): what Arpely is, then a line per page. */
const llms = () =>
  `# ${NAME}\n\n> ${LINE}\n\nArpely runs in the browser, installs as an app and works offline. Listening happens on the device, with the open-source ear-engine library (https://github.com/acarsondave/ear-engine); no account is needed.\n\n## Pages\n\n${(
    Object.entries(ROUTE_META) as [RouteId, RouteMeta][]
  )
    .map(([id, m]) => `- [${m.title.replace(/ \| Arpely$/, '')}](${urlOf(id)}): ${m.description}`)
    .join('\n')}\n`;

/**
 * Writes each screen's copy of the built index.html, robots.txt, sitemap.xml and llms.txt into `dir`.
 * Returns the URLs it wrote other than index.html, which the app's offline cache leaves out: offline, every
 * screen boots from index.html and the app sets its title.
 */
export async function writeSeo(dir: string, indexable: boolean): Promise<string[]> {
  const template = await readFile(join(dir, 'index.html'), 'utf8');
  const files: Record<string, string> = {
    '/robots.txt': robots(),
    '/sitemap.xml': sitemap(),
    '/llms.txt': llms(),
  };
  for (const id of Object.keys(APP_PATHS) as RouteId[]) {
    files[id === 'today' ? '/index.html' : `/${id}.html`] = fillPage(template, id, indexable);
  }
  noEmDash({ ...files, '/app/manifest.webmanifest': await readFile(join(dir, 'app/manifest.webmanifest'), 'utf8') });
  for (const [url, body] of Object.entries(files)) await writeFile(join(dir, url), body);
  // The preview image and the store screenshots are for other sites and the install sheet, not for offline use.
  return [...Object.keys(files).filter((u) => u !== '/index.html'), '/og.png', ...SCREENSHOTS];
}
