/* Which account the practice on this device belongs to. Kept after sign-out. */
const OWNER_KEY = 'arpely.account.owner';
/** The name this browser's own library goes by while no account has claimed it, and the account that then did. */
const LIBRARY_KEY = 'arpely.library';
const CLAIMED_KEY = 'arpely.library.claimed';

export const deviceOwner = (): string | null => localStorage.getItem(OWNER_KEY);

export function setDeviceOwner(uid: string): void {
  // Kept apart from the owner: a second account may sign in before the helper has heard of the first.
  if (deviceOwner() === null && localStorage.getItem(LIBRARY_KEY)) localStorage.setItem(CLAIMED_KEY, uid);
  localStorage.setItem(OWNER_KEY, uid);
}

/** Whether an account has claimed the practice here, so a new one starts without it. Blocked storage can't rule it out. */
export function deviceOwned(): boolean {
  try {
    return deviceOwner() !== null;
  } catch {
    return true;
  }
}

let unsaved: string | undefined;
/**
 * Whose lessons these are, as the import helper knows them: the account the library here belongs to, or this browser's own
 * library while there is none. `was`: the name they had before this account claimed them, until the helper has been told.
 */
export function libraryOwner(): { me: string; was: string | null } {
  try {
    const account = deviceOwner();
    let local = localStorage.getItem(LIBRARY_KEY);
    if (account) return { me: account, was: localStorage.getItem(CLAIMED_KEY) === account ? local : null };
    if (!local) localStorage.setItem(LIBRARY_KEY, (local = `browser-${crypto.randomUUID()}`));
    return { me: local, was: null };
  } catch {
    // Storage is off: the library lasts as long as this tab, and so does its name.
    return { me: (unsaved ??= `browser-${crypto.randomUUID()}`), was: null };
  }
}
/** The helper knows those lessons by the account's name now. */
export function libraryHandedOver(): void {
  localStorage.removeItem(LIBRARY_KEY);
  localStorage.removeItem(CLAIMED_KEY);
}
