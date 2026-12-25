/** Did the page that pushed this entry mark it? Setup's sign-in sets `{ setup: true }`, Settings' Legal links `{ settings: true }`. */
export const cameFrom = (flag: string) => !!(history.state as Record<string, unknown> | null)?.[flag];

let left: unknown;
/** Going back takes a moment, in which a second press on the same Close would go back once more. */
export function goBack() {
  if (history.state === left) return;
  left = history.state;
  history.back();
}
