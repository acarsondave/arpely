/* Every guitar recording's address and tuning. Its own file, fetched with the first guitar: 332 addresses are too much for a first visit. */
export { default as ZONES } from './samples/zones.json';

// Hashed asset URLs, so the service worker precaches them and an offline drill still has a guitar.
export const FILES = import.meta.glob<string>('./samples/*/*.{webm,mp3}', { query: '?url', import: 'default', eager: true });
