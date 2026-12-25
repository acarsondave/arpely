/** The entry for `state`, or a loud failure: a mistyped state must not quietly render another case. */
export function known<T>(table: Record<string, T>, state: string): T {
  const hit = table[state];
  if (hit === undefined) throw new Error(`Fixture: no state "${state}". Known: ${Object.keys(table).join(', ')}`);
  return hit;
}
