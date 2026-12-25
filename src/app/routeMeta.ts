import type { RouteId } from './paths';

// What a search result or a link preview shows for each page people share. The build writes these into each
// page's served HTML (scripts/seo.ts), and the app keeps them as the tab title, so a crawler that runs the
// app sees the same words as one that doesn't. Titles stay within 60 characters, descriptions within 155:
// the build fails otherwise.

export type RouteMeta = { title: string; description: string };

export const ROUTE_META: Partial<Record<RouteId, RouteMeta>> = {
  today: {
    title: 'Arpely: Guitar Practice App That Listens as You Play',
    description:
      'Daily guitar practice that hears you play: coached routines, chord-change drills, strumming with a metronome, a tuner and progress you can see.',
  },
  songs: {
    title: 'Guitar Songs with Chord Charts and Strumming | Arpely',
    description:
      'Play songs along with their chord charts and strumming patterns, and let Arpely check your timing and chord changes as you go.',
  },
  tuner: {
    title: 'Online Guitar Tuner with Your Microphone | Arpely',
    description: 'Tune your guitar in the browser: Arpely hears each string through your microphone and shows how far it is from pitch.',
  },
  progress: {
    title: 'Guitar Practice Progress: Streaks and History | Arpely',
    description: 'See every day you practised, your streak, the modules you finished and the recordings you made along the way.',
  },
  privacy: {
    title: 'Privacy Policy | Arpely',
    description: 'What Arpely keeps and why: practice stays on your device unless you sign in, and audio is heard on the device, never recorded or uploaded.',
  },
  terms: {
    title: 'Terms of Use | Arpely',
    description: 'The terms for using Arpely, the guitar practice app: your account, your content, fair use and liability.',
  },
  contact: {
    title: 'Contact Arpely Support',
    description: 'Get help with Arpely: questions, bugs, ideas or deleting your account. We usually reply within two working days.',
  },
};
