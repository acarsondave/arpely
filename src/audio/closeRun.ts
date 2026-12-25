import type { Near } from './nearStrum';

/** Strikes in a row with the same ringing chord-tone string before the drill counts the chord anyway. */
export const FORGIVE_ON = 3;
/** Close strikes further apart than this are not "in a row": the player stopped and came back. */
export const FORGIVE_WITHIN_SEC = 8;

/** Close strikes in a row with the same tone-only fault (ChordCounter's forgiven strum). */
export class CloseRun {
  private fault: { key: string; n: number; at: number } | null = null;

  /** True once this strike makes FORGIVE_ON in a row. A fault that isn't tone-only ends the run; a strike under `apart` s after the last one counted is the same placement, so it adds nothing. */
  add(n: Near, at: number, apart = 0): boolean {
    if (!n.toneOnly) this.clear();
    const key = `${n.chord}:${n.suspects.map((s) => s.string).sort().join(',')}`;
    const last = this.fault?.key === key && at - this.fault.at <= FORGIVE_WITHIN_SEC ? this.fault : null;
    if (!n.toneOnly || (last && at - last.at < apart)) return false;
    this.fault = { key, n: (last?.n ?? 0) + 1, at };
    return this.fault.n >= FORGIVE_ON;
  }

  clear() {
    this.fault = null;
  }
}
