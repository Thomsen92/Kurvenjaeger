import * as THREE from 'three';
import { ROAD_HALF, CURB, EDGE, LAPS, RAMP_H, G } from './data.js';
import { S } from './state.js';
import { clamp, angDiff, N, rand, vib, wrapIdx, TAU } from './util.js';
import { loopPoint, loopLat } from './world.js';
import { spawnPuff } from './karts.js';
import { snd } from './deco.js';
import { locate, respawn } from './cars.js';
import { giveItem } from './items.js';
import { aiControl } from './ai.js';
import { dynCar } from './dynamic.js';
import { banner, readInput } from './input.js';
import { tickNitro, awardNitro, driftNitro } from './nitro.js';
import { stepStunts, landStunts } from './stunts.js';
import { stepDrift, abortDrift, driftTurnMul, driftSlipTarget, updateDriftAngle } from './drift.js';
import { driftFx } from './fx.js';
import { DRIFT as DT } from './tuning.js';
import { resolveKartPair } from './kart-collision.js';
import { sectionContains, sectionSurface, sectionDepth } from './themed-sections.js';
import { travelStep } from './travel.js';
const STUNT_UP = new THREE.Vector3(1, 0, 0), STUNT_ID = new THREE.Quaternion();

/* ---------- Fahrphysik ---------- */
/* Looping mit echter Physik: das Auto fährt frei auf der Bahn (Lenken, Bremsen, seitlich abstürzen), die Schwerkraft bremst
   beim Hochfahren, und am Scheitel muss es schnell genug sein (v² ≥ g·R), sonst löst es sich von der Bahn und fällt.
   Ohne Boost reicht das Tempo nicht (Grenze ca. 170, Höchsttempo ohne Boost ca. 165). Links der Einfahrt fehlt der Boden. */
const LOOP_G = 72;
function tryLoop(c) {
  const L = S.world.loop, di = wrapIdx(c.idx - L.i0), p0 = S.world.pts[L.i0], psi = angDiff(c.a, p0.ang);
  if (di < 0 || di > 4 || c.s < 20 || Math.abs(c.lat - L.lc) > L.hw - 5 || Math.abs(psi) > 0.9) return false;
  c.loop = { phi: 0, rel: c.lat - L.lc, psi, prog0: c.prog - di };
  c.air = false; c.onPlat = false; c.drift = 0; c.chute = false; c.hop = false; c.feather = false;
  if (c === S.player) { banner('Looping!', '', 'show'); vib(30); }
  snd('boost');
  return true;
}
/* Löst das Auto von der Bahn: es fliegt mit seiner Geschwindigkeit weiter und stürzt ab */
function loopFall(c, p0, th, vt, vl) {
  c.loop = null; c.fall = true; c.air = false; c.onPlat = false; c.chute = false; c.hop = false;
  c.vx = p0.tx * vt * Math.cos(th) + p0.nx * vl; c.vz = p0.tz * vt * Math.cos(th) + p0.nz * vl; c.vy = vt * Math.sin(th);
  if (c === S.player) { banner('Abgestürzt!', '', 'show'); vib(60); }
}
function stepLoop(c, dt) {
  const L = S.world.loop, p0 = S.world.pts[L.i0], l = c.loop, d = c.st;
  // Steuerung wie auf der Straße; Computergegner halten Spur und Richtung
  const auto = !c.isPlayer || c.finished;
  let steerT = 0, brake = false;
  if (auto) steerT = clamp(-(l.rel * 0.05 + l.psi * 2), -1, 1);
  else { const inp = readInput(c); steerT = inp.steer; brake = inp.brake; }
  if (c.freeze > 0) { c.freeze -= dt; steerT = 0; brake = false; c.s = 0; }
  const flip = steerT === 0 || (c.steer !== 0 && Math.sign(steerT) !== Math.sign(c.steer));
  c.steer += clamp(steerT - c.steer, -(flip ? 9 : 5.5) * dt, (flip ? 9 : 5.5) * dt);

  const cs = Math.cos(l.phi), sn = Math.sin(l.phi), dC = Math.sqrt(L.R * L.R + 2 * L.R * L.k * cs + L.k * L.k);
  const th = Math.atan2(L.R * sn, L.R * cs + L.k);
  let v = c.s, psi = l.psi;
  if (brake) v = Math.max(0, v - 130 * dt);
  psi = clamp(psi + c.steer * d.turn * clamp(v / 40, 0, 1) * (1 - 0.28 * Math.max(0, clamp(v / d.max, -0.3, 1.2))) * (brake ? 1.25 : 1) * dt, -1.3, 1.3);
  let vt = v * Math.cos(psi), vl = v * Math.sin(psi);
  vt -= LOOP_G * Math.sin(th) * dt;                    // Schwerkraft entlang der Bahn
  if (c.boost > 0) { const dv = d.acc * 0.8 * dt; vt += dv * Math.cos(psi); vl += dv * Math.sin(psi); }
  // Andruck an die Bahn: vt²/R + g·cos(θ); wird er negativ oder bleibt das Auto fast stehen, löst es sich
  if (vt < 10 || vt * vt / L.R + LOOP_G * Math.cos(th) < 0) { loopFall(c, p0, th, vt, vl); return; }
  l.phi += travelStep(vt, dt) / dC; l.rel += travelStep(vl, dt);
  if (Math.abs(l.rel) > L.hw + 2) { loopFall(c, p0, th, vt, vl); return; }        // seitlich über den Rand
  v = Math.hypot(vt, vl); psi = Math.atan2(vl, vt); l.psi = psi; c.s = v;

  if (l.phi >= TAU) {
    const i = (L.i0 + L.m) % N, p = S.world.pts[i], lat = loopLat(L, TAU) + l.rel;
    c.loop = null; c.pitch = 0; c.y = 0; c.vy = 0; c.air = false; c.onPlat = true;
    c.x = p.x + p.nx * lat; c.z = p.z + p.nz * lat; c.a = p.ang + psi; c.idx = i; c.lat = lat; c.prog = l.prog0 + L.m; c.safe = i;
    c.vx = Math.cos(c.a) * c.s; c.vz = Math.sin(c.a) * c.s; c.gapCd = 0.5;
    if (c === S.player) S.shakeT = 0.22;
    return;
  }
  const q = loopPoint(L, p0, l.phi, loopLat(L, l.phi) + l.rel);
  c.x = q.x; c.y = q.y; c.z = q.z; c.a = p0.ang + psi; c.vx = Math.cos(c.a) * c.s; c.vz = Math.sin(c.a) * c.s; c.vy = 0;
  c.pitch = Math.atan2(L.R * Math.sin(l.phi), L.R * Math.cos(l.phi) + L.k);
  c.prog = l.prog0 + L.m * l.phi / TAU;
}

/* Ereignisse des Drift-Zustands: Töne, Vibration, Boost und Nitro-Gutschrift */
function onDriftEvent(c, r) {
  if (r.ev === 'level') { if (c === S.player) { snd('driftLvl', r.lvl); vib(15); } }
  else if (r.ev === 'boost') {
    c.boost = Math.max(c.boost, r.boost); c.driftN = (c.driftN | 0) + 1;
    if (c === S.player) banner('Drift-Boost!', 'Stufe ' + r.lvl, 'show');
    driftNitro(c, r.dur);
  }
}

export function stepCar(c, dt) {
  const d = c.st, pts = S.world.pts;
  c.inv = Math.max(0, c.inv - dt); c.ink = Math.max(0, c.ink - dt); c.slow = Math.max(0, c.slow - dt); c.shield = Math.max(0, c.shield - dt);
  c.boost = Math.max(0, c.boost - dt); c.padCd -= dt; c.gapCd -= dt; c.jumpCd -= dt;
  if (c.roll > 0) { c.roll -= dt; if (c.roll <= 0) { c.item = c.pending; c.itemT = rand(0.8, 2.6); } }
  if (c.fall) {
    abortDrift(c); tickNitro(c, dt, false);
    c.vy -= 520 * dt; c.y += c.vy * dt; c.x += travelStep(c.vx, dt); c.z += travelStep(c.vz, dt); c.spinAng += dt * 7; if (c.pitch) c.pitch += dt * 2.5; locate(c);
    if (c.y < -320) respawn(c);
    return;
  }
  if (c.loop) { abortDrift(c); tickNitro(c, dt, false); stepLoop(c, dt); return; }
  const auto = !c.isPlayer || c.finished;
  let steerT = 0, brake = false, nitro = false;
  if (auto) steerT = aiControl(c, dt);
  else { const inp = readInput(c); steerT = inp.steer; brake = inp.brake; nitro = inp.nitro; }
  if (c.spin > 0) { c.spin -= dt; steerT = 0; brake = false; c.spinAng += dt * 11; if (c.spin <= 0) c.spinAng = 0; }
  if (c.freeze > 0) { c.freeze -= dt; steerT = 0; brake = false; c.s = 0; c.vx = 0; c.vz = 0; }
  const nitroWasOn = c.nitroOn;
  tickNitro(c, dt, nitro && c.freeze <= 0 && c.spin <= 0);
  if (!nitroWasOn && c.nitroOn && c === S.player) snd('nitro');
  const flip = steerT === 0 || (c.steer !== 0 && Math.sign(steerT) !== Math.sign(c.steer));
  const rate = flip ? 9 : 5.5;
  c.steer += clamp(steerT - c.steer, -rate * dt, rate * dt);

  const air = c.air;
  if (!air) c.stuntQ.slerp(STUNT_ID, Math.min(1, dt * 5));
  const onGrass = !air && Math.abs(c.lat) > ROAD_HALF + CURB;
  const boosting = c.boost > 0;
  if (!auto) { const dr = stepDrift(c, dt, { brake, steerIntent: steerT, onGrass, air, ok: c.spin <= 0 && c.freeze <= 0 }); if (dr) onDriftEvent(c, dr); }
  else if (c.driftOn) abortDrift(c);
  driftFx(c, dt);
  let pT = 1, pA = 1, pG = 1;
  if (!air) for (const q of S.world.puddles) {
    const dx = c.x - q.x, dz = c.z - q.z;
    if (dx * dx + dz * dz < (q.r * 0.9) * (q.r * 0.9)) {
      if (q.type === 'water') { pT = 0.88; pG = 0.4; } else if (q.type === 'mud') { pT = 0.6; pA = 0.6; } else { pT = 0.55; pA = 0.5; }
      if (Math.abs(c.s) > 40 && Math.random() < dt * 30) spawnPuff(c.x, 3, c.z, q.type === 'water' ? 0xbfe6ff : q.type === 'mud' ? 0x6b4a2e : 0xff7ac0, 0.45, 12);
    }
  }
  const section = S.world.section;
  if (!air && sectionContains(section, c.idx) && Math.abs(c.lat) < ROAD_HALF + CURB) {
    const surface = sectionSurface(section.type);
    pT *= surface.speed; pA *= surface.accel; pG *= surface.grip;
    if (Math.abs(c.s) > 25 && Math.random() < dt * 38) spawnPuff(c.x, c.y + 3, c.z, surface.color, 0.5, 13);
    if (c === S.player && !c.sectionType) { snd('splash'); vib(18); if (section.type === 'water') banner('Unterwasserbahn!', 'Tauche ab', 'show'); }
    c.sectionType = section.type;
  } else c.sectionType = null;
  if (!air && c.dpT) { pT *= c.dpT; pA *= c.dpA; pG *= c.dpG; }
  let target = d.max * c.speedMul * (boosting ? 1.3 : 1) * (1 + c.nitroBlend * 0.32) * (onGrass ? 0.5 : 1) * (c.slow > 0 ? 0.55 : 1) * pT;
  if (!air) {
    if (c.spin > 0) c.s = Math.max(0, c.s * Math.pow(0.12, dt));
    else if (brake && !c.driftOn) c.s = Math.max(-25, c.s - (Math.abs(c.steer) > 0.35 && c.s > 50 ? 25 : 130) * dt);
    else {
      /* Im Drift bleibt das Tempo fast erhalten (kein Bremsen, höchstens DT.bleed pro Sekunde Verlust) */
      const tg = c.driftOn ? target * DT.speedFrac : target;
      if (c.s < tg) c.s = Math.min(tg, c.s + d.acc * (boosting ? 2.6 : 1) * (1 + c.nitroBlend * 1.25) * (onGrass ? 0.7 : 1) * pA * dt);
      else c.s = Math.max(tg, c.s - (onGrass ? 80 : c.driftOn ? DT.bleed : 35) * dt);
    }
  }
  // Drift: siehe stepDrift (drift.js) weiter oben
  const sr = clamp(c.s / d.max, -0.3, 1.2);
  const turnRate = d.turn * clamp(Math.abs(c.s) / 40, 0, 1) * (1 - 0.28 * Math.max(0, sr)) * (c.driftOn ? driftTurnMul(c) : brake ? 1.25 : 1) * (air ? (c.chute ? 0.75 : 0.3) : 1);
  c.a += c.steer * travelStep(turnRate, dt) * (c.s >= 0 ? 1 : -1);
  const fx = Math.cos(c.a), fz = Math.sin(c.a);
  {
    const grip = air ? (c.chute ? 2.4 : 0.8) : d.grip * (onGrass ? 0.6 : 1) * (c.driftOn ? DT.gripMul : brake ? 0.5 : 1) * (boosting ? 1.2 : 1) * pG;
    const k = 1 - Math.exp(-grip * dt);
    /* Das Driftziel lenkt die Bewegung nach außen; der sichtbare Winkel folgt der tatsächlichen Geschwindigkeit. */
    let tx = fx, tz = fz;
    if (!air && c.driftOn) { const va = c.a - driftSlipTarget(c); tx = Math.cos(va); tz = Math.sin(va); }
    c.vx += (tx * c.s - c.vx) * k; c.vz += (tz * c.s - c.vz) * k;
  }
  if (!air) updateDriftAngle(c, dt);
  c.x += travelStep(c.vx, dt); c.z += travelStep(c.vz, dt);
  locate(c);

  if (S.world.loop && !c.air && tryLoop(c)) return;
  // bewegliche Plattformen, hängende/rotierende Hindernisse, Kisten; sup = tragende Fläche (Hubrampe, Falltür, Schiebeplattform)
  const sup = dynCar(c, dt);
  // Insel, Rampen, Abgrund
  const onPlat = (Math.abs(c.lat) < EDGE && !S.world.gap[c.idx]) || sup.solid;
  const sectionY = sectionDepth(S.world.section, c.idx);
  c.onPlat = onPlat;
  if (!c.air) {
    if (S.world.launch[c.idx] && Math.abs(c.lat) < ROAD_HALF + 2 && c.s > 25 && c.gapCd <= 0) {
      c.air = true; c.chute = false; c.hop = false; c.vy = 0.8 * c.s + 20; c.gapCd = 1.5; c.y = RAMP_H; c.drift = 0;
      if (c === S.player) vib(30);
    } else if (!onPlat) { c.fall = true; c.vy = -40; c.drift = 0; if (c === S.player) { banner('Abgestürzt!', '', 'show'); vib(60); } }
    else {
      c.safe = c.idx;
      const gy = sup.solid ? sup.h : sectionY || (Math.abs(c.lat) < ROAD_HALF ? S.world.rampH[c.idx] : 0);
      if (c.deckY > 1.5 && c.y - gy > 1.5) { c.air = true; c.hop = true; c.chute = false; c.vy = clamp(c.dvy || 0, -40, 160); }   // Plattform fällt weg oder endet: Kart hebt ab
      else { c.dvy = (gy - c.y) / Math.max(dt, 0.001); c.y = gy; }
      c.pitch = sectionContains(S.world.section, c.idx) ? Math.atan2(sectionDepth(S.world.section, c.idx + 1) - sectionDepth(S.world.section, c.idx - 1), 2 * S.world_ds) : 0;
      c.deckY = sup.solid ? sup.h : 0;
    }
  } else {
    stepStunts(c, dt);
    if (c.feather) c.stuntQ.multiply(new THREE.Quaternion().setFromAxisAngle(STUNT_UP, dt * TAU / 1.15));
    c.vy -= G * dt;
    if (c.vy < 0 && !c.chute && !c.hop) { c.chute = true; c.vTerm = 34 + 36 * c.st.mass; if (c === S.player) banner('Fallschirm!', '', 'show'); }
    if (c.chute) c.vy = Math.max(c.vy, -c.vTerm);
    c.y += c.vy * dt;
    const gl = sup.solid ? sup.h : sectionY;
    if (c.y <= gl && c.vy < 0) {
      c.chute = false; const wasFeather = c.feather; c.hop = false; c.feather = false;
      if (onPlat) { c.air = false; c.y = gl; c.vy = 0; c.boost = Math.max(c.boost, wasFeather ? 0.9 : 0.35); const trick = landStunts(c); if (!wasFeather && trick.points && c === S.player) banner('Saubere Landung!', trick.points + ' Punkte', 'show'); if (!wasFeather && trick.points && c.isPlayer && S.bossMode) S.bossDamage?.(Math.min(60, trick.points / 12)); if (!wasFeather && trick.fall) { c.fall = true; c.vy = -30; } if (!c.fall && c.airTime >= 0.55) awardNitro(c, Math.min(16, 5 + c.airTime * 2), true); c.airTime = 0; if (c === S.player) S.shakeT = 0.18; for (let i = 0; i < 4; i++) spawnPuff(c.x, 3, c.z, 0xe8e8e8, 0.4, 6); }
      else { c.air = false; c.fall = true; if (c === S.player) { banner('Abgestürzt!', '', 'show'); vib(60); } }
    }
  }
  if (c.fall) return;
  c.airTime = c.air ? (c.airTime || 0) + dt : 0;

  if (onGrass && Math.abs(c.s) > 40 && Math.random() < dt * 28) spawnPuff(c.x - fx * 10, 3, c.z - fz * 10, S.world.def.decor === 'forest' ? 0x7a9a5a : 0xb79bff);
  for (const pd of S.world.pads) {
    if (Math.abs(wrapIdx(c.idx - pd.idx)) <= 3 && Math.abs(c.lat - (pd.lat || 0)) < 36 && c.padCd <= 0 && !c.air) { c.boost = Math.max(c.boost, 1.1); c.padCd = 1.2; }
  }
  for (const station of S.world.nitroStations || []) {
    const dx = c.x - station.x, dz = c.z - station.z;
    if (!c.air && dx * dx + dz * dz < 24 * 24 && (c.nitroStations[station.id] || 0) <= c.nitroTime) {
      awardNitro(c, station.amount);
      c.nitroStations[station.id] = c.nitroTime + 10;
      if (c === S.player) snd('pickup');
    }
  }
  if (!c.air) for (const jp of S.world.jumps) {
    const dx = c.x - jp.x, dz = c.z - jp.z;
    if (c.jumpCd <= 0 && dx * dx + dz * dz < 19 * 19) {
      c.air = true; c.hop = true; c.chute = false; c.vy = (jp.power || 125) + 0.3 * c.s; c.y = 1; c.jumpCd = 1; c.drift = 0; jp.anim = 0.45; c.jumpN = (c.jumpN | 0) + 1;
      for (let i = 0; i < 5; i++) spawnPuff(jp.x, 4, jp.z, 0xffd23f, 0.4, 14);
      if (c === S.player) vib(25);
    }
  }
  for (const b of S.world.boxes) {
    if (b.t > 0 || c.y > 10) continue;
    const dx = c.x - b.x, dz = c.z - b.z;
    if (dx * dx + dz * dz < 18 * 18 && giveItem(c)) { b.t = 4; b.mesh.visible = false; }
  }
  const wrongWay = Math.abs(angDiff(c.a, pts[c.idx].ang)) > 2.1 && Math.abs(c.s) > 5;
  c.wrong = wrongWay ? c.wrong + dt : 0;
  c.stuck = (Math.abs(c.s) < 10 && !c.air && c.spin <= 0) ? c.stuck + dt : 0;
  if (c.stuck > 2.5) { const p = pts[c.idx]; c.x = p.x; c.z = p.z; c.a = p.ang; c.vx = c.vz = 0; c.s = 0; c.stuck = 0; c.lat = 0; }

  const lapNow = Math.floor(c.prog / N);
  if (lapNow > c.lap && lapNow >= 1) {
    const lt = S.raceT - c.lapStart; c.lapStart = S.raceT;
    if (!c.bestLap || lt < c.bestLap) c.bestLap = lt;
    c.lap = lapNow;
    if (c === S.player && lapNow < LAPS) banner('Runde ' + (lapNow + 1), 'von ' + LAPS, 'show');
  } else if (lapNow < c.lap) c.lap = Math.max(0, lapNow);
  if (!c.finished && c.prog >= LAPS * N) {
    c.finished = true; c.finishT = S.raceT;
    if (c === S.player) banner('Ziel!', '', 'stay');
    if (!S.bossMode && c.isPlayer && S.cars.every(o => !o.isPlayer || o.finished)) { S.state = 'finish'; S.finishWait = 2.4; }
  }
}

export function collide() {
  for (let i = 0; i < S.cars.length; i++) for (let j = i + 1; j < S.cars.length; j++) {
    const a = S.cars[i], b = S.cars[j];
    if ((a.remote && b.remote) || a.fall || b.fall || Math.abs(a.y - b.y) > 12) continue;
    const impact = resolveKartPair(a, b);
    if (impact > 12) {
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      for (let k = 0; k < Math.min(5, Math.ceil(impact / 20)); k++) spawnPuff(mx, (a.y + b.y) / 2 + 5, mz, 0xffdf9b, 0.3, 8);
      if (a === S.player || b === S.player) { S.shakeT = Math.max(S.shakeT, Math.min(0.27, 0.08 + impact / 550)); snd('bump'); vib(Math.min(45, 10 + impact / 3)); }
    }
  }
}
export const rankKey = c => c.finished ? 1e7 - c.finishT : c.prog;
export const sorted = () => S.cars.slice().sort((a, b) => rankKey(b) - rankKey(a));
