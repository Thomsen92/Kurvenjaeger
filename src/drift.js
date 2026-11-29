import { DRIFT as T } from './tuning.js';

/* ---------- Drift-Zustand (nur menschliche Fahrer) ----------
   c.drift ist wie bisher die Driftzeit in Sekunden. Setzt ein anderer Code (Treffer, Rampe, Einfrieren)
   c.drift auf 0, erkennt stepDrift das als Abbruch ohne Boost. */
export function initDrift(c) {
  c.driftOn = false; c.driftDir = 1; c.driftAng = 0; c.driftLvl = 0; c.driftLock = 0; c.driftHop = 0; c.driftGrass = 0; c.dustT = null;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function endDrift(c, release) {
  const lvl = c.driftLvl, dur = c.drift;
  c.driftOn = false; c.driftLock = T.lock; c.drift = 0; c.driftLvl = 0; c.driftGrass = 0;
  if (release && lvl >= 1) return { ev: 'boost', lvl, dur, boost: T.boostTimes[lvl - 1] };
  return { ev: 'abort', lvl, dur, boost: 0 };
}
export const abortDrift = c => (c.driftOn ? endDrift(c, false) : null);

/* o: { brake, steerIntent?, onGrass, air, ok }. Gibt ein Drift-Ereignis oder null zurück. */
export function stepDrift(c, dt, o) {
  c.driftLock = Math.max(0, c.driftLock - dt);
  c.driftHop = Math.max(0, c.driftHop - dt);
  let res = null;
  if (c.driftOn) {
    c.driftGrass = o.onGrass ? c.driftGrass + dt : 0;
    if (!o.ok || o.air || c.drift === 0 || c.s < T.minKeep || c.driftGrass > T.grassMax) res = endDrift(c, false);
    else if (!o.brake) res = endDrift(c, true);
    else {
      c.drift += dt;
      let lvl = 0; for (const t of T.lvlTimes) if (c.drift >= t) lvl++;
      if (lvl > c.driftLvl) { c.driftLvl = lvl; res = { ev: 'level', lvl, dur: c.drift, boost: 0 }; }
    }
  } else if (o.brake && Math.abs(o.steerIntent ?? c.steer) >= T.steerStart && c.s >= T.minStart && !o.air && o.ok && !o.onGrass && c.driftLock <= 0) {
    c.driftOn = true; c.driftDir = (o.steerIntent ?? c.steer) > 0 ? 1 : -1; c.drift = 1e-4; c.driftLvl = 0; c.driftHop = T.hopT; c.driftGrass = 0;
    res = { ev: 'start', lvl: 0, dur: 0, boost: 0 };
  }
  return res;
}

/* Gewünschte seitliche Fahrtrichtung; die sichtbare Schrägstellung wird aus der realen Bewegung gemessen. */
export function driftSlipTarget(c) {
  if (!c.driftOn) return 0;
  const rel = clamp(c.steer * c.driftDir, -1, 1);
  return c.driftDir * Math.max(T.angMin, T.angBase + T.angSteer * rel) * T.velShare;
}

export function updateDriftAngle(c, dt) {
  if (!c.driftOn && Math.abs(c.driftAng) < 0.002) { c.driftAng = 0; return; }
  const moving = Math.hypot(c.vx, c.vz) > 1;
  const headingDiff = moving ? c.a - Math.atan2(c.vz, c.vx) : 0;
  const target = clamp(Math.atan2(Math.sin(headingDiff), Math.cos(headingDiff)), -0.6, 0.6);
  const tau = c.driftOn ? T.angTau : T.angOutTau;
  c.driftAng += (target - c.driftAng) * (1 - Math.exp(-dt / tau));
}

/* Lenkfaktor im Drift: stetig von 1 (geradeaus) bis turnIn bzw. turnOut */
export function driftTurnMul(c) {
  const rel = clamp(c.steer * c.driftDir, -1, 1);
  return 1 + (rel >= 0 ? (T.turnIn - 1) * rel : (1 - T.turnOut) * rel);
}

/* Remote-Spieler: Winkel nur aus den Drift-Flags der Netzwerkdaten glätten */
export function stepRemoteDrift(c, dt, on, lvl) {
  c.driftHop = Math.max(0, c.driftHop - dt);
  if (on && !c.driftOn) { c.driftHop = T.hopT; c.driftDir = c.steer >= 0 ? 1 : -1; }
  c.driftOn = on; c.driftLvl = on ? lvl : 0;
  const target = on ? c.driftDir * (T.angBase + T.angSteer * 0.5) : 0;
  c.driftAng += (target - c.driftAng) * (1 - Math.exp(-dt / (on ? T.angTau : T.angOutTau)));
}
