/**
 * Safari starts an AudioContext only inside a user activation, and WebKit has honoured some touch events and not others,
 * so every kind of tap tries. The listeners stay until the context runs, and come back when iOS suspends or interrupts it.
 */
export const UNLOCK = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
