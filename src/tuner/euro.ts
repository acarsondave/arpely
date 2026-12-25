/* One-euro filter on the cents (Casiez et al., CHI 2012): heavy smoothing while the needle rests, light while a peg turns. */
const MIN_CUTOFF = 1.5;
const BETA = 0.05;
const D_CUTOFF = 1;

export type Euro = { x: number; dx: number; t: number };

const alpha = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));

export function euro(prev: Euro | null, x: number, t: number): Euro {
  if (!prev) return { x, dx: 0, t };
  const dt = Math.max(t - prev.t, 1e-3);
  const dx = prev.dx + alpha(D_CUTOFF, dt) * ((x - prev.x) / dt - prev.dx);
  return { x: prev.x + alpha(MIN_CUTOFF + BETA * Math.abs(dx), dt) * (x - prev.x), dx, t };
}
