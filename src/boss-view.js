import * as THREE from 'three';
import { S } from './state.js';
import { scene } from './core.js';

let model = null, marker = null, projectile = null, arms = [];
const mat = (color, options = {}) => new THREE.MeshPhongMaterial({ color, shininess: 65, ...options });
const ball = (parent, color, x, y, z, sx, sy, sz) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat(color));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
};

export function resetBossView() {
  if (model) scene.remove(model);
  if (marker) scene.remove(marker);
  if (projectile) scene.remove(projectile);
  model = marker = projectile = null; arms = [];
}

function makeModel(index) {
  const g = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group();
  const white = 0xf8f6ec, black = 0x272733, pink = 0xff74b5, yellow = 0xffdf38;
  if (index === 0) {
    ball(g, white, 0, 44, 0, 38, 34, 31);
    ball(g, white, 18, 76, 0, 29, 25, 26);
    for (const z of [-19, 19]) { ball(g, black, 43, 81, z, 6, 7, 6); ball(g, white, 13, 101, z, 8, 17, 7); }
    for (const [x, y, z] of [[-17, 54, -22], [8, 36, 29], [-6, 68, 22]]) ball(g, black, x, y, z, 12, 10, 5);
    ball(g, 0xffb8c9, 38, 64, 0, 14, 10, 19);
    for (const z of [-9, 9]) ball(g, black, 49, 68, z, 2, 2, 2);
  } else if (index === 1) {
    ball(g, pink, 0, 44, 0, 36, 39, 30);
    ball(g, pink, 13, 78, 0, 29, 29, 26);
    for (const z of [-22, 22]) { ball(g, pink, -3, 101, z, 12, 13, 10); ball(g, 0xffa7d3, 3, 102, z, 6, 6, 3); }
    ball(g, 0xffb7dd, 38, 72, 0, 12, 9, 15);
    ball(g, 0xb33774, 46, 75, 0, 3, 3, 3);
  } else {
    ball(g, yellow, 0, 45, 0, 39, 34, 32);
    ball(g, yellow, 22, 78, 0, 30, 28, 28);
    ball(g, 0xff8a24, 52, 68, 0, 20, 6, 18);
    ball(g, 0xffb34e, 47, 73, 0, 15, 5, 16);
    for (const z of [-24, 24]) ball(g, yellow, -21, 52, z, 25, 16, 9);
  }
  for (const z of [-14, 14]) { ball(g, 0xffffff, 37, 84, z, 7, 8, 6); ball(g, black, 43, 84, z, 3, 4, 3); }
  for (const z of [-25, 25]) {
    const arm = z < 0 ? armL : armR; arm.position.set(0, 68, z); g.add(arm);
    ball(arm, index === 0 ? white : index === 1 ? pink : yellow, -5, -18, z < 0 ? -10 : 10, 13, 27, 13);
  }
  arms = [armL, armR]; return g;
}

function ensure() {
  if (model?.userData.index === S.boss.index) return;
  resetBossView(); model = makeModel(S.boss.index); model.userData.index = S.boss.index; scene.add(model);
  marker = new THREE.Mesh(new THREE.TorusGeometry(45, 3, 8, 40), mat(0xff6537, { emissive: 0xaa2200 }));
  marker.rotation.x = Math.PI / 2; scene.add(marker);
  projectile = new THREE.Mesh(new THREE.IcosahedronGeometry(17, 1), mat(S.boss.index === 1 ? 0xff5aa5 : S.boss.index === 2 ? 0x4fb7ff : 0xe6e1d7)); scene.add(projectile);
}

export function renderBoss(dt, ref) {
  if (!S.bossMode || !S.boss || !ref) { resetBossView(); return; }
  ensure();
  const b = S.boss, p = S.world.pts[(ref.idx + 36) % S.world.pts.length], t = performance.now() / 1000;
  model.position.set(p.x + p.nx * 92, -4, p.z + p.nz * 92);
  model.rotation.y = -p.ang;
  model.rotation.z = b.state === 'defeated' ? Math.min(1.2, model.rotation.z + dt * 0.7) : Math.sin(t * (b.angry ? 4 : 2)) * 0.04;
  model.position.y += b.state === 'defeated' ? -12 : Math.sin(t * 2) * 3;
  arms[0].rotation.x = b.state === 'strike' ? Math.sin(t * 12) * 1.2 : Math.sin(t * 2) * 0.15;
  arms[1].rotation.x = -arms[0].rotation.x;
  marker.visible = !!b.attack && (b.state === 'warn' || b.state === 'strike');
  projectile.visible = !!b.attack && b.state === 'strike';
  if (marker.visible) {
    marker.position.set(b.attack.x, 2, b.attack.z); marker.scale.setScalar(b.attack.r / 45);
    marker.material.color.setHex(b.state === 'strike' ? 0xff2626 : 0xffb43b);
    marker.rotation.z += dt * 1.5;
  }
  if (projectile.visible) {
    projectile.position.set(b.attack.x, b.attack.type === 'projectile' ? 18 + Math.max(0, b.timer) * 90 : 12, b.attack.z);
    projectile.scale.setScalar(b.attack.type === 'obstacle' ? 1.8 : 1);
    projectile.rotation.y += dt * 5;
  }
}
