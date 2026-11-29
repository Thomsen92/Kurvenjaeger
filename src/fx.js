import * as THREE from 'three';
import { scene } from './core.js';
import { spawnPuff } from './karts.js';
import { DRIFT_COLORS } from './tuning.js';
import { driftDustCount } from './drift-dust.js';

/* ---------- Drift-Effekte: Funken, Rauch, Reifenspuren (alles aus festen Pools) ---------- */
const MARKS = 60, marks = [];
const markG = new THREE.PlaneGeometry(5, 1.6); markG.userData.keep = true;
for (let i = 0; i < MARKS; i++) {
  const m = new THREE.Mesh(markG, new THREE.MeshBasicMaterial({ color: 0x14161c, transparent: true, opacity: 0, depthWrite: false }));
  m.rotation.order = 'YXZ'; m.visible = false; scene.add(m); marks.push({ m, life: 0 });
}
let mi = 0;
function mark(x, y, z, ang) {
  const k = marks[mi++ % MARKS];
  k.life = 2; k.m.visible = true; k.m.position.set(x, y + 0.35, z); k.m.rotation.set(-Math.PI / 2, -ang, 0);
}
export function resetMarks() { for (const k of marks) { k.life = 0; k.m.visible = false; } for (const d of dust) { d.life = 0; d.m.visible = false; } }
export function updateMarks(dt) {
  for (const k of marks) if (k.life > 0) { k.life -= dt; k.m.material.opacity = Math.max(0, Math.min(0.45, k.life * 0.3)); if (k.life <= 0) k.m.visible = false; }
}

const SPARK_RATE = [0, 34, 52, 72];

/* Comic-Wolke mit drei runden Ausbuchtungen und einer kräftigen Kontur. */
const dustCanvas = document.createElement('canvas'); dustCanvas.width = 128; dustCanvas.height = 96;
const dustCtx = dustCanvas.getContext('2d');
function dustCircle(x, y, r) { dustCtx.beginPath(); dustCtx.arc(x, y, r, 0, Math.PI * 2); dustCtx.fill(); }
dustCtx.fillStyle = '#765342';
for (const [x, y, r] of [[32, 58, 24], [61, 42, 31], [94, 59, 23]]) dustCircle(x, y, r);
dustCtx.fillStyle = '#ead1aa';
for (const [x, y, r] of [[32, 57, 20], [61, 41, 27], [94, 58, 19]]) dustCircle(x, y, r);
dustCtx.fillStyle = '#fff0cd';
dustCircle(49, 30, 9); dustCircle(83, 50, 6);
const dustTex = new THREE.CanvasTexture(dustCanvas);
const dust = [], DUST_POOL = 120;
for (let i = 0; i < DUST_POOL; i++) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, opacity: 0, depthWrite: false }));
  m.visible = false; scene.add(m); dust.push({ m, life: 0, max: 0, vx: 0, vz: 0, rise: 0, size: 0 });
}
let dustI = 0;
function spawnDust(c, side, fx, fz, px, pz) {
  const d = dust[dustI++ % DUST_POOL];
  d.life = d.max = 0.52 + Math.random() * 0.16;
  d.size = 20 + Math.random() * 7;
  d.vx = c.vx * 0.55 - fx * 7 + px * side * 9;
  d.vz = c.vz * 0.55 - fz * 7 + pz * side * 9;
  d.rise = 8 + Math.random() * 5;
  d.m.position.set(c.x - fx * 11 + px * side * 6, c.y + 4, c.z - fz * 11 + pz * side * 6);
  d.m.material.rotation = (Math.random() - 0.5) * 0.28;
  d.m.material.opacity = 1; d.m.visible = true;
  d.m.scale.set(d.size, d.size * 0.75, 1);
}
export function updateDriftDust(dt) {
  for (const d of dust) if (d.life > 0) {
    d.life = Math.max(0, d.life - dt);
    const t = 1 - d.life / d.max;
    d.m.position.x += d.vx * dt; d.m.position.z += d.vz * dt; d.m.position.y += d.rise * dt;
    d.m.scale.set(d.size * (1 + t * 0.6), d.size * 0.75 * (1 + t * 0.6), 1);
    d.m.material.opacity = Math.pow(1 - t, 1.3);
    if (d.life <= 0) d.m.visible = false;
  }
}
/* Wird für jedes driftende Kart (eigenes und fremdes) einmal pro Simulationsschritt aufgerufen */
export function driftFx(c, dt) {
  const active = c.driftOn && !c.air && !c.fall && !c.loop;
  const bursts = driftDustCount(c, dt, active);
  if (!active) return;
  const fx = Math.cos(c.a), fz = Math.sin(c.a), px = -fz, pz = fx, lvl = c.driftLvl | 0;
  for (let i = 0; i < bursts; i++) for (const side of [-1, 1]) spawnDust(c, side, fx, fz, px, pz);
  if (lvl > 0) for (const s of [-1, 1]) if (Math.random() < dt * SPARK_RATE[lvl]) spawnPuff(c.x - fx * 10 + px * s * 6, 3, c.z - fz * 10 + pz * s * 6, DRIFT_COLORS[lvl], 0.28, 7, 0.3);
  c.markT = (c.markT || 0) + dt;
  if (c.markT > 0.05) { c.markT = 0; const a = Math.atan2(c.vz, c.vx); for (const s of [-1, 1]) mark(c.x - fx * 9 + px * s * 6, c.y, c.z - fz * 9 + pz * s * 6, a); }
}
