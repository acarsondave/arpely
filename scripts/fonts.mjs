// Captures paint the bundled Roboto, not the fallback.

const OPTIONAL = /font-display:\s*optional/g;

/**
 * Roboto is `font-display: optional` (tokens.css), so a fresh headless page that misses the first layout paints
 * the fallback for its whole life. Captures measured DejaVu: wider labels, a chord chip dropped from the Today
 * header. Loading the faces and reloading didn't fix it (the dev server revalidates the font). This serves
 * the context's stylesheets with `block` instead, so every capture paints Roboto, as a returning visitor sees it.
 * Only the swap rule changes.
 */
export async function paintBundledFonts(context) {
  await context.route(/\.css(\?|$)/, async (route) => {
    const response = await route.fetch({ maxRetries: 3 });
    const body = await response.text();
    // The body changed length and is already decoded: drop the headers that describe the original bytes.
    const { 'content-length': _length, 'content-encoding': _encoding, ...headers } = response.headers();
    await route.fulfill({ status: response.status(), headers, body: body.replace(OPTIONAL, 'font-display: block') });
  });
}
