/* Zielwerte für den laufenden Motor. Der WebAudio-Knoten glättet die Übergänge. */
export function engineTone(speed, active, boosted) {
  const v = Math.max(0, Math.min(1.25, Number.isFinite(speed) ? speed : 0));
  return {
    frequency: 58 + v * 105 + (boosted ? 22 : 0),
    cutoff: 260 + v * 1250 + (boosted ? 360 : 0),
    volume: active ? 0.017 + v * 0.026 + (boosted ? 0.009 : 0) : 0
  };
}
