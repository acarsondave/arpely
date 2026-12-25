/* Keeps an Arpely account caught up with Daily Fret, which people can go on using. */
import type { Firestore } from 'firebase/firestore';
import { onVisible } from '../audio/visible';
import type { Db } from '../store/db';
import { catchUpLegacy } from './legacySync';

/** Returns this close together ask once: each asks the server for the whole old document. */
const GAP_MS = 60_000;

/**
 * Catches up now, each time the app is in front again and on reconnecting, until `live` says this start was
 * replaced. An account with no Daily Fret practice is asked once a start: most have none.
 */
export function followLegacy(fs: Firestore, uid: string, db: () => Promise<Db>, live: () => boolean, onChanged: () => void) {
  let asked = 0;
  const check = async () => {
    if (!live()) return stop();
    // Either way: a clock put right may now be behind the last check.
    if (!navigator.onLine || Math.abs(Date.now() - asked) < GAP_MS) return;
    asked = Date.now();
    try {
      const found = await catchUpLegacy(fs, uid, db, live);
      if (!found) stop();
      else if (found.changed > 0 && live()) onChanged();
    } catch (err) {
      // The next return asks again, however soon.
      asked = 0;
      console.error('Account: could not catch up on Daily Fret practice', err);
    }
  };
  const again = () => void check();
  const off = onVisible(again);
  window.addEventListener('online', again);
  const stop = () => {
    off();
    window.removeEventListener('online', again);
  };
  again();
}
