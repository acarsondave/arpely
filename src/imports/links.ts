import type { NewLesson } from '../plan/importList';

/* Links to lessons, as people paste them. */

const HOST = /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/;
const ID = /^[\w-]{11}$/;

function urlOf(link: string): URL | null {
  try {
    return new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
  } catch {
    return null;
  }
}
/** The video a link opens, however it is written: short, long, Shorts, live, with a time or from inside a playlist. */
export function videoIn(link: string): string | null {
  const url = urlOf(link);
  if (!url || !HOST.test(url.hostname)) return null;
  const [first = '', second = ''] = url.pathname.split('/').filter(Boolean);
  const id = url.hostname.endsWith('youtu.be') ? first : ['shorts', 'live', 'embed', 'v'].includes(first) ? second : (url.searchParams.get('v') ?? '');
  return ID.test(id) ? id : null;
}
/** A whole playlist. A video copied from inside one is that video. */
export function isPlaylist(link: string): boolean {
  const url = urlOf(link);
  return !!url && HOST.test(url.hostname) && url.searchParams.has('list') && !videoIn(link);
}

/**
 * A link wherever it sits in a text: in brackets or quotes, in a numbered list, with or without its https, or right behind
 * another one. A second https after a = belongs to the first link. YouTube's links are plain letters, so any other sign ends
 * one, except an accent with more of the link behind it: a channel's name can come before the video.
 */
const LINK = /(?:https?:\/\/|www\.|(?:[\w-]+\.)*youtu(?:be(?:-nocookie)?\.com|\.be)\/)(?:=https?:\/\/|[\u00c0-\u024f](?=[^\s&]{0,100}&)|(?!https?:\/\/)[^\s,;|<>"'`()[\]{}\u0080-\uffff])+/gi;

/** Everything in the text that looks like a link, each lesson once. */
export function linksIn(text: string): string[] {
  // What ends a sentence is not part of the link. A video's id can end in - or _, so those stay.
  const links = (text.match(LINK) ?? []).map((l) => l.replace(/[.!?:*]+$/, ''));
  return [...new Map(links.map((l) => [videoIn(l) ?? l, l])).values()];
}

const NAME_MS = 8000;
/** The name YouTube gives a video, so its row has one before the helper exists. Null when it doesn't say: the helper finds out why. */
export async function nameOf(link: string): Promise<NewLesson['video'] | null> {
  const id = videoIn(link);
  if (!id) return null;
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://youtu.be/${id}`)}`, { signal: AbortSignal.timeout(NAME_MS) });
    const said = res.ok ? ((await res.json()) as { title?: unknown; author_name?: unknown }) : null;
    return typeof said?.title === 'string' ? { id, title: said.title, by: typeof said.author_name === 'string' ? said.author_name : '', seconds: null } : null;
  } catch {
    // Offline, or YouTube is out of reach: the link stands in for the name.
    return null;
  }
}
