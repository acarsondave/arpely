import { loadFirst } from './screens';

/** Fills the library from the address's fixture, and has the screen's code ready so a capture never shows a wait. */
export async function openFixture(root: HTMLElement) {
  try {
    const { loadFixture } = await import('./fixtures');
    await loadFixture(location.search);
    await loadFirst();
  } catch (err) {
    // A broken fixture must not pass for a blank screen.
    // An element, not a text node: a script can wait for #root to have a child element.
    const pre = document.createElement('pre');
    pre.textContent = `Fixture failed: ${String(err)}`;
    root.replaceChildren(pre);
    document.getElementById('boot')?.remove();
    throw err;
  }
}
