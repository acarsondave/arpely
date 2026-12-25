import { APP_PATHS } from '../app/paths';

/* Where a riff opens: the drill, its editor, or a blank editor, all under Songs. */

export const RIFF_PARAM = 'riff';
export const riffPath = (id: string) => `${APP_PATHS.songs}?${RIFF_PARAM}=${encodeURIComponent(id)}`;
/** The riff editor: `?riff=<id>&edit` for a saved riff, `?riff=new` for a blank one. */
export const RIFF_EDIT = 'edit';
export const NEW_RIFF = 'new';
export const riffEditPath = (id: string) => `${riffPath(id)}&${RIFF_EDIT}`;
