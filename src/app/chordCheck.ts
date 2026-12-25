import { APP_PATHS } from './paths';
import { backOr, navigate } from './router';

/* Progress's "Play what you know": setup's chord step over the Journey tab. It's an entry in history,
   so Back closes it, and a reload keeps it open. */
const JOURNEY = `${APP_PATHS.progress}?view=journey`;

export const isChordCheck = (search: string) => new URLSearchParams(search).get('check') === 'chords';

export const openChordCheck = () => navigate(`${JOURNEY}&check=chords`, { state: { check: true } });

/** Back when the check was pushed here; opened from a link or a reload there is nothing to go back to. */
export const closeChordCheck = () => backOr('check', JOURNEY);
