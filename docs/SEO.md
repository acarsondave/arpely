# Search and link previews

Every page is the app: `/` is Today, and there are no marketing pages. This file covers how the build makes those pages readable to search engines and link previews.

## What the build writes

- `scripts/seo.ts` runs at the end of `npm run build`. For each app screen it writes a copy of `index.html` with that screen's head (`index.html`, `songs.html` and so on), plus `robots.txt`, `sitemap.xml` and `llms.txt`.
- The offline cache leaves all of them out except `index.html`, cached as `/`, which every screen boots from offline.
- The screens people share have their own title, description, canonical and hreflang in `src/app/routeMeta.ts`, which the app also uses as the tab title. The rest carry `noindex` and stay out of the sitemap.
- The build fails on a title over 60 characters, a description over 155, or an em dash in a served page or the manifest.
- Every page has Open Graph and Twitter cards with `public/og.png` (1200x630). The home page also carries JSON-LD.
- Each page serves its own heading and a short description in plain text, which the app removes when it starts. Privacy, Terms and Contact serve their whole text from `src/settings/legalText.ts`, the same source the app draws them from.
- The manifest (`public/app/manifest.webmanifest`) keeps `id: /app`, so existing installs stay the same app.

## Serving

The Worker (`src/worker/index.ts`) serves each screen's path from its file, and sends a page file's own name (`/songs.html`) to the screen's path with a 301, so each page has one address. Old `/app` addresses are served from the same files, and their canonical names the new address. Any other path without a file extension gets the app with a real 404.

Built files, the coach's clips and the app icons skip the Worker, because Worker requests are limited per day on Cloudflare's free plan and plain files are not. A missing file in those folders gets Cloudflare's plain 404. Their headers come from `_headers`, which the build writes from the Worker's own list in `src/worker/headers.ts`.

## Public and preview builds

A normal build is not meant for search. Every page carries `noindex` in a meta tag, and the Worker adds an `X-Robots-Tag` header on every host except `arpely.com`.

`ARPELY_PUBLIC=1` makes the public build, which drops the meta tag on the shared screens. It stops unless:

- `EFFECTIVE` in `src/settings/legalDate.ts` is set, the date the privacy policy and terms take effect
- the four `VITE_FIREBASE_*` values are set, in `.env.local` or the shell
- no `VITE_*_EMULATOR` value is set

The Content-Security-Policy in `src/worker/headers.ts` lets the browser reach only Firebase's three hosts. A new account service needs its host added there.
