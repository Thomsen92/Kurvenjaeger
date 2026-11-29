const INTERVAL = 0.09;

/* Feste Zeitabstände statt Zufall: gleichmäßiger Staub auch bei schwankender Bildrate. */
export function driftDustCount(c, dt, active) {
  if (!active) { c.dustT = null; return 0; }
  const elapsed = (c.dustT ?? INTERVAL) + dt;
  c.dustT = elapsed % INTERVAL;
  return Math.min(3, Math.floor((elapsed + 1e-8) / INTERVAL));
}
