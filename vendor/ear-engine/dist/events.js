/**
 * The ear-engine event representation (schema `ear-engine/events@0`).
 *
 * Design rules (what apps can rely on):
 *  - Never quantise away information the signal carries: notes keep a continuous cents contour,
 *    not only a MIDI integer; unpitched onsets are first-class; pitch-class frames exist for
 *    harmony without forcing a note decision.
 *  - Never hide uncertainty: every event has a `confidence` (0..1) AND a `confidenceKind` saying
 *    what that number is. None of the kinds is a calibrated probability of correctness.
 *  - The engine may refuse: an `AbstainEvent` says "I do not know here, and why", which is
 *    different from "there is nothing here".
 *  - Times are seconds from the start of the supplied audio, as `number`.
 */
export const EVENT_SCHEMA = 'ear-engine/events@0';
