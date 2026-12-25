import { describe, expect, it } from 'vitest';
import { check, fillPage, headFor } from './seo.ts';
import { CONTACT_DETAILS } from '../src/settings/legalText.ts';
import { ROUTE_META } from '../src/app/routeMeta.ts';

const jsonLdOf = (head: string) => JSON.parse(/<script type="application\/ld\+json">(.*)<\/script>/.exec(head)?.[1] ?? 'null');

describe('search metadata', () => {
  it('gives a shared screen its own canonical, and keeps noindex until the launch switch', () => {
    const songs = headFor('songs', false);
    expect(songs).toContain('<link rel="canonical" href="https://arpely.com/songs" />');
    expect(songs).toContain('noindex');
    expect(headFor('songs', true)).not.toContain('noindex');
  });

  it('keeps screens nobody shares out of search, even after launch', () => {
    const settings = headFor('settings', true);
    expect(settings).toContain('noindex');
    expect(settings).not.toContain('rel="canonical"');
  });

  it('keeps the email and business address out of every head, and refuses metadata that holds them', () => {
    for (const id of Object.keys(ROUTE_META) as (keyof typeof ROUTE_META)[])
      for (const detail of CONTACT_DETAILS) expect(headFor(id, true).toLowerCase()).not.toContain(detail.toLowerCase());
    expect(() => check('contact', { title: 'Contact', description: 'Write to Support@Arpely.com' })).toThrow('contact details stay on the legal pages');
  });

  it('describes the app, its maker and the site on the home page, with no price while none is set', () => {
    const types = jsonLdOf(headFor('today', true))['@graph'].map((n: { '@type': string }) => n['@type']);
    expect(types).toEqual(['Organization', 'WebSite', 'WebApplication']);
    expect(headFor('today', true)).not.toContain('offers');
    expect(jsonLdOf(headFor('songs', true))).toBeNull();
  });
});

describe('served pages', () => {
  const TEMPLATE = '<head><!-- seo:head --></head><main id="intro"><!-- seo:intro --></main>';
  const introOf = (html: string) => /<main id="intro">([\s\S]*)<\/main>/.exec(html)?.[1] ?? '';

  it('opens each shared screen with its own heading', () => {
    expect(introOf(fillPage(TEMPLATE, 'songs', false))).toContain('<h1 class="text-title1 font-semibold">Guitar songs');
    expect(introOf(fillPage(TEMPLATE, 'tuner', false))).not.toEqual(introOf(fillPage(TEMPLATE, 'today', false)));
  });

  it('serves the legal pages in full, with a mail link and no em dash', () => {
    const terms = introOf(fillPage(TEMPLATE, 'terms', true));
    expect(terms).toContain('<ol class="mt-3 text-label2 wrap-break-word ps-6 list-decimal">');
    expect(terms).toContain('<strong class="font-semibold text-label">Law.</strong> These terms are governed by the laws of the State of Kentucky, USA.');
    expect(terms).toContain('<span class="inline-block max-w-full">(creativecommons.org/</span><wbr><span class="inline-block max-w-full">licenses/</span><wbr><span class="inline-block max-w-full">by/</span><wbr><span class="inline-block max-w-full">4.0),</span> modified');
    expect(introOf(fillPage(TEMPLATE, 'contact', true))).toContain('<a class="font-medium underline" href="mailto:support@arpely.com">support@arpely.com</a>');
    expect(fillPage(TEMPLATE, 'privacy', true)).toContain('<link rel="canonical" href="https://arpely.com/privacy" />');
    for (const id of ['privacy', 'terms', 'contact'] as const) expect(fillPage(TEMPLATE, id, true)).not.toContain('\u2014');
  });

  it('refuses a template it cannot fill', () => {
    expect(() => fillPage('<head><!-- seo:head --></head>', 'today', false)).toThrow('seo:intro');
  });
});
