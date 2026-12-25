type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };
export const connection = () => (navigator as Navigator & { connection?: Connection }).connection;

/** Why a background download should wait for the network, or null when it can go. */
export function held(): 'data' | 'offline' | null {
  if (!navigator.onLine) return 'offline';
  const c = connection();
  return c?.saveData || c?.effectiveType === '2g' || c?.effectiveType === 'slow-2g' ? 'data' : null;
}
