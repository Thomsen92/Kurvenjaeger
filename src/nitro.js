export function initNitro(c) {
  c.nitro = 100; c.nitroOn = false; c.nitroBlend = 0;
  c.nitroTime = 0; c.nitroWindow = 0; c.nitroGained = 0; c.nitroDriftCd = 0; c.nitroStations = {};
}

export function tickNitro(c, dt, held) {
  c.nitroTime += dt;
  c.nitroDriftCd = Math.max(0, c.nitroDriftCd - dt);
  if (c.nitroTime - c.nitroWindow >= 12) { c.nitroWindow = c.nitroTime; c.nitroGained = 0; }
  if (!held) c.nitroOn = false;
  else if (!c.nitroOn && c.nitro >= 10) c.nitroOn = true;
  if (c.nitroOn) {
    c.nitro = Math.max(0, c.nitro - 24 * dt);
    if (c.nitro === 0) c.nitroOn = false;
  }
  c.nitroBlend += ((c.nitroOn ? 1 : 0) - c.nitroBlend) * Math.min(1, dt * 5);
}

export function awardNitro(c, amount, limited = false) {
  if (limited) amount = Math.min(amount, Math.max(0, 45 - c.nitroGained));
  const gain = Math.min(Math.max(0, amount), 100 - c.nitro);
  c.nitro += gain;
  if (limited) c.nitroGained += gain;
  return gain;
}

export function driftNitro(c, duration) {
  if (duration < 0.8 || c.nitroDriftCd > 0) return 0;
  c.nitroDriftCd = 0.7;
  return awardNitro(c, Math.min(14, 5 + 9 * (1 - Math.exp(-(duration - 0.8) / 1.5))), true);
}
