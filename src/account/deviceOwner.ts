/* Which account the practice on this device belongs to. Kept after sign-out. */
const OWNER_KEY = 'arpely.account.owner';

export const deviceOwner = (): string | null => localStorage.getItem(OWNER_KEY);

export const setDeviceOwner = (uid: string): void => localStorage.setItem(OWNER_KEY, uid);

/** Whether an account has claimed the practice here, so a new one starts without it. Blocked storage can't rule it out. */
export function deviceOwned(): boolean {
  try {
    return deviceOwner() !== null;
  } catch {
    return true;
  }
}
