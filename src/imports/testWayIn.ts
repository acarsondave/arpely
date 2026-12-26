import { act } from 'react';

/* The way in as a test sees it: which device it is on, and what its dialog says and does. */

const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36';
const SAFARI = 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
export const ON = {
  windows: { userAgent: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME}`, maxTouchPoints: 0 },
  mac: { userAgent: `${MAC} ${CHROME}`, maxTouchPoints: 0 },
  linux: { userAgent: `Mozilla/5.0 (X11; Linux x86_64) ${CHROME}`, maxTouchPoints: 0 },
  chromebook: { userAgent: `Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${CHROME}`, maxTouchPoints: 0 },
  macSafari: { userAgent: `${MAC} ${SAFARI}`, maxTouchPoints: 0 },
  ipad: { userAgent: `${MAC} ${SAFARI}`, maxTouchPoints: 5 },
  iphone: { userAgent: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${SAFARI}`, maxTouchPoints: 5 },
};

export const on = (which: keyof typeof ON) => {
  for (const [key, value] of Object.entries(ON[which])) Object.defineProperty(navigator, key, { value, configurable: true });
};
export const dialog = () => document.querySelector('[role=dialog]');
export const says = () => dialog()?.textContent ?? '';
export const button = (name: string) => [...(dialog()?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === name);
export const press = (name: string) => act(async () => button(name)?.click());
export const link = () => dialog()?.querySelector<HTMLAnchorElement>('a[download]');
/** Presses the download without leaving the page for it. */
export const download = () => act(async () => {
  link()?.addEventListener('click', (e) => e.preventDefault());
  link()?.click();
});
export const words = () => {
  const drawn = dialog()?.cloneNode(true) as HTMLElement;
  drawn.querySelectorAll('[role=img], [aria-hidden=true], .sr-only').forEach((e) => e.remove());
  const walk = document.createTreeWalker(drawn, NodeFilter.SHOW_TEXT);
  const all: string[] = [];
  while (walk.nextNode()) all.push(...(walk.currentNode.textContent ?? '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)));
  return all.length;
};
