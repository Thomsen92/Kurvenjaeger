import * as THREE from 'three';
import { scene } from './core.js';
import { spawnPuff } from './karts.js';
import { DRIFT_COLORS } from './tuning.js';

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
export function resetMarks() { for (const k of marks) { k.life = 0; k.m.visible = false; } }
export function updateMarks(dt) {
  for (const k of marks) if (k.life > 0) { k.life -= dt; k.m.material.opacity = Math.max(0, Math.min(0.45, k.life * 0.3)); if (k.life <= 0) k.m.visible = false; }
}

const SPARK_RATE = [0, 34, 52, 72];
/* Wird für jedes driftende Kart (eigenes und fremdes) einmal pro Simulationsschritt aufgerufen */
export function driftFx(c, dt) {
  if (!c.driftOn || c.air || c.fall || c.loop) return;
  const fx = Math.cos(c.a), fz = Math.sin(c.a), px = -fz, pz = fx, lvl = c.driftLvl | 0;
  if (Math.random() < dt * 18) spawnPuff(c.x - fx * 10, 2, c.z - fz * 10, 0xd8d8d8, 0.5, 4);
  if (lvl > 0) for (const s of [-1, 1]) if (Math.random() < dt * SPARK_RATE[lvl]) spawnPuff(c.x - fx * 10 + px * s * 6, 3, c.z - fz * 10 + pz * s * 6, DRIFT_COLORS[lvl], 0.28, 7, 0.3);
  c.markT = (c.markT || 0) + dt;
  if (c.markT > 0.05) { c.markT = 0; const a = Math.atan2(c.vz, c.vx); for (const s of [-1, 1]) mark(c.x - fx * 9 + px * s * 6, c.y, c.z - fz * 9 + pz * s * 6, a); }
}
