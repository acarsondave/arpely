/* How long after its attack a strum's ring may still name it, seconds. */

/** The ring is first checked about 0.2 s in. */
export const NAMED_BY_SEC = 0.45;

/**
 * For a strum that a second one has to back up. On a phone, a Dm's open D string can drown the other strings for over half a
 * second, so its ring names it late. Any later than this, more grips that aren't the chord pass for it.
 */
export const LATE_NAMED_BY_SEC = 0.7;
