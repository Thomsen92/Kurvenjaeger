import * as THREE from 'three';
import { GAPLEN, EDGE, ROAD_HALF, CURB, RAMP_H } from './data.js';
import { S } from './state.js';
import { N, TAU, angDiff, rand } from './util.js';
import { scene, canvasTex, sun, makeTopTex, makeRoadTex, bas, checkTex, lam, bannerTex, boxTex, sphereG, padTex } from './core.js';
import { makeJumpPad } from './karts.js';
import { buildPuddles, buildWalkers, buildTheme } from './deco.js';
import { planDynamic, buildDynamic } from './dynamic.js';
import { chooseSection, sectionContains, sectionDepth } from './themed-sections.js';

/* Band entlang der Strecke. hA/hB dürfen Zahlen oder Funktionen des Stützpunkts sein. */
export function ribbon(pts, segs, latA, latB, hA, hB, tile, c1, c2, seg) {
  const pos = [], uv = [], col = [], idx = [];
  const cc1 = c1 && new THREE.Color(c1), cc2 = c2 && new THREE.Color(c2);
  const fa = typeof hA === 'function' ? hA : () => hA, fb = typeof hB === 'function' ? hB : () => hB;
  for (const i of segs) {
    const j = (i + 1) % N, a = pts[i], b = pts[j];
    const v0 = i * S.world_ds / tile, v1 = (i + 1) * S.world_ds / tile;
    const base = pos.length / 3;
    pos.push(a.x + a.nx * latA, fa(i), a.z + a.nz * latA, a.x + a.nx * latB, fb(i), a.z + a.nz * latB,
      b.x + b.nx * latA, fa(i + 1), b.z + b.nz * latA, b.x + b.nx * latB, fb(i + 1), b.z + b.nz * latB);
    uv.push(0, v0, 1, v0, 0, v1, 1, v1);
    if (cc1) { const c = (Math.floor(i / seg) % 2) ? cc1 : cc2; for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b); }
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (cc1) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
S.world_ds = 5;

export function disposeGroup(g) { g.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); }); }

export function pickGaps(turn, count, len) {
  const res = [];
  for (let k = 0; k < count; k++) {
    let from = Math.floor(N * (0.14 + 0.84 * k / count)); const to = Math.floor(N * (0.14 + 0.84 * (k + 1) / count) - 40);
    if (k > 0) from = Math.max(from, res[k - 1].i + len + 170);
    if (from >= to) from = to - 2;
    let bi = from, bc = 9;
    for (let i = from; i < to; i += 2) {
      let c = 0;
      for (let q = -26; q <= len + 30; q += 3) c = Math.max(c, turn[(i + q + N) % N]);
      if (c < bc) { bc = c; bi = i; }
    }
    res.push({ i: bi, len });
  }
  return res;
}

/* Kurze Pfosten nahe der Straße geben auch bei konstantem Tempo sichtbare Bewegung am Bildrand. */
function buildRoadsidePosts(group, pts, near, avoid, color) {
  const spots = [], step = Math.max(1, Math.round(65 / S.world_ds));
  for (let i = 0; i < N; i += step) {
    if (near[i] || avoid[i]) continue;
    const p = pts[i];
    for (const side of [-1, 1]) {
      const lat = side * (ROAD_HALF + CURB + 12);
      spots.push([p.x + p.nx * lat, p.z + p.nz * lat]);
    }
  }
  const stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(2, 2.6, 12, 6), lam(0xf8f8ef), spots.length);
  const cap = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 3, 6), lam(color), spots.length);
  const obj = new THREE.Object3D();
  spots.forEach(([x, z], i) => {
    obj.position.set(x, 6, z); obj.updateMatrix(); stem.setMatrixAt(i, obj.matrix);
    obj.position.y = 13; obj.updateMatrix(); cap.setMatrixAt(i, obj.matrix);
  });
  stem.instanceMatrix.needsUpdate = true; cap.instanceMatrix.needsUpdate = true;
  group.add(stem, cap);
}

/* Kurzer Streckenwechsel: flaches Wasser, Schlamm oder Sirup; im Wasser ein durchsichtiges Unterwasserdach. */
function buildThemedSection(group, pts, section, def) {
  if (!section) return;
  const type = section.type, segs = Array.from({ length: section.length }, (_, k) => section.start + k);
  const depth = i => sectionDepth(section, i);
  if (type === 'water') {
    group.add(new THREE.Mesh(ribbon(pts, segs, -EDGE, EDGE, i => depth(i) - 0.2, i => depth(i) - 0.2, 128), new THREE.MeshLambertMaterial({ color: 0x398d9e, side: THREE.DoubleSide })));
    group.add(new THREE.Mesh(ribbon(pts, segs, -ROAD_HALF, ROAD_HALF, i => depth(i) + 0.3, i => depth(i) + 0.3, 75), new THREE.MeshLambertMaterial({ map: makeRoadTex(def), side: THREE.DoubleSide })));
    const curb = new THREE.MeshLambertMaterial({ color: 0x9deeff, side: THREE.DoubleSide });
    for (const s of [-1, 1]) group.add(new THREE.Mesh(ribbon(pts, segs, s * ROAD_HALF, s * (ROAD_HALF + CURB), i => depth(i) + 0.37, i => depth(i) + 0.37, 60), curb));
  }
  const tint = type === 'water' ? 0x39b9e9 : type === 'mud' ? 0x815436 : 0xff66b9;
  const edge = type === 'water' ? 0x167fae : type === 'mud' ? 0x4b3022 : 0xbf337f;
  const wet = new THREE.MeshLambertMaterial({ color: tint, transparent: true, opacity: type === 'water' ? 0.58 : 0.73, depthWrite: false, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(ribbon(pts, segs, -ROAD_HALF, ROAD_HALF, i => depth(i) + 0.51, i => depth(i) + 0.51, 90), wet));
  const sideMat = new THREE.MeshLambertMaterial({ color: edge, transparent: true, opacity: 0.87, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const a = s * (ROAD_HALF + CURB), b = s * (EDGE + 22);
    group.add(new THREE.Mesh(ribbon(pts, segs, a, b, i => depth(i) + 0.48, i => depth(i) + 0.48, 110), sideMat));
  }
  const trim = new THREE.MeshLambertMaterial({ color: type === 'water' ? 0xa4efff : type === 'mud' ? 0xe4bf83 : 0xffd4e9 });
  const ringGeo = new THREE.TorusGeometry(ROAD_HALF + 7, 2.5, 6, 36, Math.PI);
  for (let i = section.start; i <= section.start + section.length; i += 8) {
    const p = pts[i], arch = new THREE.Mesh(ringGeo, trim);
    arch.position.set(p.x, depth(i) + 7, p.z); arch.rotation.y = -p.ang - Math.PI / 2;
    if (type === 'water') arch.scale.y = 0.5;
    group.add(arch);
  }
  if (type === 'water') {
    const waterTop = new THREE.MeshLambertMaterial({ color: 0x4fc7ed, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
    const surface = new THREE.MeshLambertMaterial({ color: 0x83e5f7, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
    const wave = i => 0.8 + Math.sin(i * 0.38) * 0.5;
    group.add(new THREE.Mesh(ribbon(pts, segs, -EDGE - 24, EDGE + 24, wave, wave, 100), surface));
    for (const s of [-1, 1]) {
      group.add(new THREE.Mesh(ribbon(pts, segs, s * (ROAD_HALF + 7), s * (EDGE + 24), 0, 0, 100), waterTop));
      group.add(new THREE.Mesh(ribbon(pts, segs, s * (EDGE + 24), s * (EDGE + 24), -65, 0, 100), waterTop));
    }
    const pos = [], indices = [], half = ROAD_HALF + 7, slices = 12;
    for (let k = 0; k <= section.length; k++) {
      const p = pts[section.start + k];
      for (let j = 0; j <= slices; j++) {
        const phi = Math.PI * j / slices, lat = -half * Math.cos(phi), y = depth(section.start + k) + 7 + 42 * Math.sin(phi);
        pos.push(p.x + p.nx * lat, y, p.z + p.nz * lat);
        if (k && j) { const q = k * (slices + 1) + j; indices.push(q - slices - 2, q - 1, q - slices - 1, q - slices - 1, q - 1, q); }
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(indices); geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x5bd7f5, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })));
    const bubbleMat = new THREE.MeshLambertMaterial({ color: 0xc7f8ff, transparent: true, opacity: 0.7 });
    for (let k = 0; k < section.length; k += 4) {
      const p = pts[section.start + k], side = k % 2 ? -1 : 1;
      for (let j = 0; j < 3; j++) {
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.5 + j, 8, 6), bubbleMat);
        const lat = side * (ROAD_HALF - 11 - j * 8);
        bubble.position.set(p.x + p.nx * lat, depth(section.start + k) + 8 + j * 13, p.z + p.nz * lat); group.add(bubble);
      }
    }
  }
}

export function buildWorld(def) {
  if (S.world) { scene.remove(S.world.group); disposeGroup(S.world.group); }
  const group = new THREE.Group();
  const M = 64, ctrl = [];
  for (let i = 0; i < M; i++) { const t = i / M * TAU, r = def.R * def.f(t); ctrl.push(new THREE.Vector3(Math.cos(t) * r, 0, Math.sin(t) * r)); }
  const curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal');
  const sp = curve.getSpacedPoints(N);
  const pts = [];
  for (let i = 0; i < N; i++) pts.push({ x: sp[i].x, z: sp[i].z });
  for (let i = 0; i < N; i++) {
    const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N], p = pts[i];
    let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    p.tx = tx; p.tz = tz; p.nx = -tz; p.nz = tx; p.ang = Math.atan2(tz, tx);
  }
  const turn = pts.map((p, i) => Math.abs(angDiff(pts[(i + 20) % N].ang, p.ang)));
  let length = 0;
  for (let i = 0; i < N; i++) length += Math.hypot(pts[(i + 1) % N].x - pts[i].x, pts[(i + 1) % N].z - pts[i].z);
  S.world_ds = length / N;

  // Abgründe und Rampen
  const gaps = pickGaps(turn, def.gaps, GAPLEN);
  const gap = new Uint8Array(N), launch = new Uint8Array(N), near = new Uint8Array(N), rampH = new Float32Array(N + 2);
  for (const g of gaps) {
    for (let k = 1; k < g.len; k++) gap[(g.i + k) % N] = 1;
    for (let k = -1; k <= 1; k++) launch[(g.i + k + N) % N] = 1;
    for (let k = -44; k <= g.len + 6; k++) near[(g.i + k + N) % N] = 1;
    for (let k = -6; k <= 0; k++) rampH[(g.i + k + N) % N] = RAMP_H * (k + 6) / 6;
  }
  // Looping (nur Strecken mit def.loop): gerades Stück ohne Abgründe suchen; die Straße darunter entfällt, wer ohne Boost kommt, stürzt ab
  let loop = null;
  if (def.loop) {
    const ds = S.world_ds, m = Math.round(70 / ds);
    let bi = -1, bc = 9;
    for (let i = Math.floor(N * 0.2); i < Math.floor(N * 0.9); i += 3) {
      let bad = false, c = 0;
      for (let q = -64; q <= m + 60; q += 3) { const j = (i + q + N) % N; if (near[j]) { bad = true; break; } c = Math.max(c, turn[j]); }
      if (!bad && c < bc) { bc = c; bi = i; }
    }
    if (bi >= 0) {
      const a = pts[bi], b = pts[(bi + m) % N], shift = Math.hypot(b.x - a.x, b.z - a.z);
      loop = { i0: bi, m, R: LOOP_R, k: shift / TAU, shift, lc: ROAD_HALF / 2, hw: ROAD_HALF / 2 - 1 };
      for (let k = 0; k < m; k++) gap[(bi + k) % N] = 1;
      for (let k = -44; k <= m + 6; k++) near[(bi + k + N) % N] = 1;
    }
  }
  // Langen Themenabschnitt vor Hindernissen reservieren; die Wasserbahn bekommt Platz für Abfahrt, Tiefe und Auffahrt.
  const nearGap = near.slice();
  const section = chooseSection({ near, avoid: new Uint8Array(N), gap, turn }, def.puddle === 'water' ? 260 : 90, def.puddle === 'water');
  if (section) {
    section.type = def.puddle;
    for (let i = section.start - 10; i < section.start + section.length + 10; i++) near[i] = 1;
  }
  // Dynamische Streckenelemente (Hämmer, Plattformen, Kisten ...): Platz festlegen, Abschnitte mit Abgrund aus der Insel nehmen
  const plan = planDynamic(def, turn, near, gap), avoid = plan.avoid;
  const solidSeg = [];
  for (let i = 0; i < N; i++) { let ok = !plan.pit[i]; for (const g of gaps) { const d = (i - g.i + N) % N; if (d < g.len) ok = false; } if (loop && (i - loop.i0 + N) % N < loop.m) ok = false; if (section && section.type === 'water' && sectionContains(section, i)) ok = false; if (ok) solidSeg.push(i); }
  const rampSegs = [];
  for (const g of gaps) for (let k = -6; k < 0; k++) rampSegs.push((g.i + k + N) % N);
  const rampFn = off => i => rampH[i % N] + off;

  // Himmel
  scene.background = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, def.sky[0]); gr.addColorStop(0.75, def.sky[1]); gr.addColorStop(1, def.sky[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const fogHex = new THREE.Color(def.sky[1]).getHex();
  scene.fog = new THREE.Fog(fogHex, 1000, 5200);
  S.renderer.setClearColor(fogHex);
  sun.color.setHex(def.sun);

  // Insel: Oberseite, Klippen, Unterseite
  const topMat = new THREE.MeshLambertMaterial({ map: makeTopTex(def.top, def.sprinkles) });
  group.add(new THREE.Mesh(ribbon(pts, solidSeg, -EDGE, EDGE, -0.2, -0.2, 128), topMat));
  const cliffMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(ribbon(pts, solidSeg, EDGE, EDGE - 30, -0.2, -80, 128, def.cliff[0], def.cliff[1], 4), cliffMat));
  group.add(new THREE.Mesh(ribbon(pts, solidSeg, -EDGE, -EDGE + 30, -0.2, -80, 128, def.cliff[0], def.cliff[1], 4), cliffMat));
  group.add(new THREE.Mesh(ribbon(pts, solidSeg, -EDGE + 30, EDGE - 30, -80, -80, 128, def.cliff[0], def.cliff[1], 4), cliffMat));
  // Straße und Randsteine
  group.add(new THREE.Mesh(ribbon(pts, solidSeg, -ROAD_HALF, ROAD_HALF, 0.3, 0.3, 75), new THREE.MeshLambertMaterial({ map: makeRoadTex(def) })));
  const curbMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  group.add(new THREE.Mesh(ribbon(pts, solidSeg, -ROAD_HALF - CURB, -ROAD_HALF, 0.35, 0.35, 60, def.curb[0], def.curb[1], 3), curbMat));
  group.add(new THREE.Mesh(ribbon(pts, solidSeg, ROAD_HALF, ROAD_HALF + CURB, 0.35, 0.35, 60, def.curb[0], def.curb[1], 3), curbMat));
  buildThemedSection(group, pts, section, def);
  buildRoadsidePosts(group, pts, near, avoid, def.curb[0]);
  // Rampen
  const rampMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(ribbon(pts, rampSegs, -ROAD_HALF, ROAD_HALF, rampFn(0.5), rampFn(0.5), 60, 0xffd23f, 0x2b2f3a, 1), rampMat));
  group.add(new THREE.Mesh(ribbon(pts, rampSegs, -ROAD_HALF, -ROAD_HALF, 0, rampFn(0.5), 60, 0xffd23f, 0x2b2f3a, 1), rampMat));
  group.add(new THREE.Mesh(ribbon(pts, rampSegs, ROAD_HALF, ROAD_HALF, 0, rampFn(0.5), 60, 0xffd23f, 0x2b2f3a, 1), rampMat));
  for (const g of gaps) {
    const p = pts[g.i % N], grp = new THREE.Group(); grp.position.set(p.x, 0, p.z); grp.rotation.y = -p.ang;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, RAMP_H + 1), lam(0xe8791f, { side: THREE.DoubleSide }));
    face.rotation.y = Math.PI / 2; face.position.set(0, (RAMP_H + 1) / 2, 0); grp.add(face);
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(3, 24, 3), lam(0x2b3040)); post.position.set(-4, 12, s * (ROAD_HALF + 5)); grp.add(post); const ball = new THREE.Mesh(sphereG, bas(0xff4b3e)); ball.scale.setScalar(4); ball.position.set(-4, 26, s * (ROAD_HALF + 5)); grp.add(ball); }
    group.add(grp);
  }

  if (loop) buildLoop(def, group, pts, loop);

  // Start und Ziel
  const p0 = pts[0];
  const lineG = new THREE.Group(); lineG.position.set(p0.x, 0.45, p0.z); lineG.rotation.y = -(p0.ang + Math.PI / 2);
  const linePlane = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 8), bas(0xffffff, { map: checkTex }));
  linePlane.rotation.x = -Math.PI / 2; lineG.add(linePlane); group.add(lineG);
  const gantry = new THREE.Group(); gantry.position.set(p0.x, 0, p0.z); gantry.rotation.y = -p0.ang;
  const postM = lam(0x2b3040), W = ROAD_HALF + 12;
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(4, 54, 4), postM); post.position.set(0, 27, s * W); gantry.add(post); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(5, 16, W * 2), postM); beam.position.set(0, 46, 0); gantry.add(beam);
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 - 4, 14), bas(0xffffff, { map: bannerTex }));
  ban.rotation.y = -Math.PI / 2; ban.position.set(-2.8, 46, 0); gantry.add(ban);
  group.add(gantry);

  // Boost-Felder
  const pads = [];
  const addPad = (idx, lat = 0) => {
    idx = (idx + N) % N; const p = pts[idx];
    const pg = new THREE.Group(); pg.position.set(p.x + p.nx * lat, 0.5, p.z + p.nz * lat); pg.rotation.y = -p.ang;
    for (const zz of [-16, 16]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(34, 30), bas(0xffffff, { map: padTex }));
    m.rotation.x = -Math.PI / 2; m.position.z = zz; pg.add(m); } group.add(pg); pads.push({ idx, lat });
  };
  const pc = Math.round(N / 145);
  for (let k = 0; k < pc; k++) { const idx = Math.floor(k * N / pc + N / (2 * pc)); if (!avoid[idx]) addPad(idx); }
  for (const g of gaps) addPad(g.i - 16);
  if (loop) addPad(loop.i0 - 14, loop.lc);

  // Nitro-Stationen liegen auf freien Straßenabschnitten, mit Abstand zu Rampen und Looping.
  const nitroStations = [];
  const stationCount = Math.round(N / 125);
  for (let k = 0; k < stationCount; k++) {
    let idx = Math.floor((k + 0.3) * N / stationCount);
    for (let n = 0; n < N && (near[idx] || avoid[idx] || gap[idx] || rampH[idx] > 0); n++) idx = (idx + 1) % N;
    const p = pts[idx], amount = [15, 30, 50][k % 3];
    const x = p.x, z = p.z, marker = new THREE.Group();
    marker.position.set(x, 2, z); marker.rotation.y = -p.ang;
    const color = amount === 15 ? 0x45dfff : amount === 30 ? 0x3d92ff : 0xffa62d;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 2, 20), bas(color, { transparent: true, opacity: 0.7 }));
    marker.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(12, 2, 8, 20), bas(0xffffff));
    ring.rotation.x = Math.PI / 2; ring.position.y = 2; marker.add(ring);
    group.add(marker); nitroStations.push({ id: k, idx, x, z, amount, mesh: marker });
  }

  // Item-Würfel
  const boxes = [], boxG = new THREE.BoxGeometry(11, 11, 11); boxG.userData.keep = true;
  const boxMat = bas(0xffffff, { map: boxTex });
  const bc = Math.round(N / 116);
  for (let k = 0; k < bc; k++) {
    let idx = Math.floor((k + 0.5) * N / bc);
    while (avoid[idx % N] || idx < 30) idx += 12;
    idx %= N; const p = pts[idx];
    for (const lat of [-44, -22, 0, 22, 44]) {
      const bx = p.x + p.nx * lat, bz = p.z + p.nz * lat;
      const m = new THREE.Mesh(boxG, boxMat); m.position.set(bx, 11, bz); group.add(m);
      boxes.push({ x: bx, z: bz, mesh: m, t: 0 });
    }
  }
  // Sprungpads
  const jumps = [], jc = Math.round(N / 110);
  for (let k = 0; k < jc; k++) {
    let idx = Math.floor((k + 0.5) * N / jc + rand(-12, 12)); idx = (idx + N) % N;
    if (avoid[idx] || idx < 40 || idx > N - 20) continue;
    const p = pts[idx], lat = [-44, 44, 0, 22, -22][k % 5], jx = p.x + p.nx * lat, jz = p.z + p.nz * lat;
    const jg = makeJumpPad(); jg.scale.setScalar(1.5); jg.position.set(jx, 0.4, jz); jg.rotation.y = -p.ang; group.add(jg);
    jumps.push({ x: jx, z: jz, mesh: jg, anim: 0, power: 125 + (k % 3) * 17 });
  }
  let bigIdx = Math.floor(N * 0.65);
  for (let n = 0; n < N && (near[bigIdx] || avoid[bigIdx] || gap[bigIdx]); n++) bigIdx = (bigIdx + 1) % N;
  const big = pts[bigIdx], bigPad = makeJumpPad(); bigPad.scale.setScalar(2.2);
  bigPad.position.set(big.x, 0.4, big.z); bigPad.rotation.y = -big.ang; group.add(bigPad);
  jumps.push({ x: big.x, z: big.z, mesh: bigPad, anim: 0, power: 235 });
  const bossItems = [];
  for (let k = 0; k < 12; k++) {
    let idx = Math.floor((k + 0.35) * N / 12);
    for (let n = 0; n < N && (near[idx] || avoid[idx] || gap[idx]); n++) idx = (idx + 1) % N;
    const p = pts[idx], lat = k % 2 ? -22 : 22, x = p.x + p.nx * lat, z = p.z + p.nz * lat;
    const mesh = new THREE.Group(); mesh.position.set(x, 12, z);
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(7, 1), bas(0xffc52e)); mesh.add(orb);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(10, 1.5, 6, 18), bas(0xffffff)); ring.rotation.x = Math.PI / 2; mesh.add(ring);
    mesh.visible = false; group.add(mesh); bossItems.push({ id: k, idx, x, z, mesh });
  }
  S.world = { def, group, pts, turn, gaps, gap, launch, near, avoid, rampH, pads, nitroStations, bossItems, boxes, jumps, length, loop, nearGap, section };
  S.world.dyn = buildDynamic(plan, group, pts, def);
  buildScenery(def, group, pts);
  buildPuddles(def, group, pts);
  buildWalkers(def, group, pts);
  scene.add(group);
  buildMini(def, pts);
}

export const LOOP_R = 80;
/* Mitte der Looping-Bahn bei phi: wandert von rechts (Einfahrt) nach links (Ausfahrt), damit die Bahnen nicht durch sich hindurchführen */
export const loopLat = (L, phi) => L.lc - 2 * L.lc * phi / TAU;
/* Punkt im Looping: phi 0..2π, lat = seitlicher Abstand zur Streckenmitte. Kreis in der senkrechten Ebene der Fahrtrichtung, nach vorn um shift versetzt. */
export function loopPoint(L, p0, phi, lat) {
  const s = L.R * Math.sin(phi) + L.k * phi, h = L.R * (1 - Math.cos(phi));
  return new THREE.Vector3(p0.x + p0.tx * s + p0.nx * lat, h, p0.z + p0.tz * s + p0.nz * lat);
}
export function buildLoop(def, group, pts, L) {
  const p0 = pts[L.i0], J = 96, pos = [], uv = [], idx = [];
  let arc = 0, prev = null;
  for (let j = 0; j <= J; j++) {
    const phi = j / J * TAU, lc = loopLat(L, phi), a = loopPoint(L, p0, phi, lc - L.hw), b = loopPoint(L, p0, phi, lc + L.hw), mid = loopPoint(L, p0, phi, lc);
    if (prev) arc += mid.distanceTo(prev); prev = mid;
    pos.push(a.x, a.y + 0.3, a.z, b.x, b.y + 0.3, b.z); uv.push(0, arc / 120, 1, arc / 120);
    if (j < J) { const q = j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  group.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: makeRoadTex(def), side: THREE.DoubleSide })));
  // Randrohre
  const railM = new THREE.MeshLambertMaterial({ color: def.curb[0] });
  for (const s of [-1, 1]) {
    const cv = new THREE.CatmullRomCurve3(Array.from({ length: J + 1 }, (_, j) => loopPoint(L, p0, j / J * TAU, loopLat(L, j / J * TAU) + s * (L.hw + 2))));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(cv, J, 3.2, 6, false), railM));
  }
  // Pfeiler und Querbalken
  const postM = lam(0x2b3040), sc = L.k * Math.PI, top = 2 * L.R;
  const pg = new THREE.Group(); pg.position.set(p0.x + p0.tx * sc, 0, p0.z + p0.tz * sc); pg.rotation.y = -p0.ang;
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(7, top + 22, 7), postM); post.position.set(0, (top + 22) / 2 - 40, s * (ROAD_HALF + 20)); pg.add(post);
    const ball = new THREE.Mesh(sphereG, bas(0xff4b3e)); ball.scale.setScalar(6); ball.position.set(0, top + 28, s * (ROAD_HALF + 20)); pg.add(ball);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(7, 7, (ROAD_HALF + 20) * 2), postM); beam.position.set(0, top + 14, 0); pg.add(beam);
  group.add(pg);
  // Hinweisschild vor dem Boost-Feld
  const sp = pts[(L.i0 - 30 + N) % N], sg = new THREE.Group(); sg.position.set(sp.x, 0, sp.z); sg.rotation.y = -sp.ang;
  const W = ROAD_HALF + 12;
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(4, 48, 4), postM); post.position.set(0, 24, s * W); sg.add(post); }
  const sb = new THREE.Mesh(new THREE.BoxGeometry(5, 14, W * 2), postM); sb.position.set(0, 42, 0); sg.add(sb);
  const tex = canvasTex(512, 96, (c, w, h) => {
    c.fillStyle = '#12151e'; c.fillRect(0, 0, w, h); c.fillStyle = '#4fd8ff'; c.font = '40px "Russo One", Arial Black, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('LOOPING · RECHTS · BOOST!', w / 2, h / 2 + 2);
  });
  const sban = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 - 4, 12), bas(0xffffff, { map: tex })); sban.rotation.y = -Math.PI / 2; sban.position.set(-2.8, 42, 0); sg.add(sban);
  group.add(sg);
}

export function buildScenery(def, group, pts) {
  const tmp = new THREE.Object3D(), color = new THREE.Color();
  const keep = g => { g.userData.keep = true; return g; };
  buildTheme(def, group, pts);
  // Wolkenmeer unter der Insel
  const cloudG = keep(new THREE.SphereGeometry(1, 10, 6));
  const clouds = new THREE.InstancedMesh(cloudG, bas(0xffffff, { transparent: true, opacity: 0.93 }), 150);
  for (let i = 0; i < 150; i++) {
    const a = rand(0, TAU), r = Math.sqrt(Math.random()) * def.R * 3.8;
    tmp.position.set(Math.cos(a) * r, rand(-240, -120), Math.sin(a) * r); tmp.scale.set(rand(80, 210), rand(18, 36), rand(80, 210)); tmp.rotation.set(0, 0, 0); tmp.updateMatrix();
    clouds.setMatrixAt(i, tmp.matrix);
  }
  group.add(clouds);
  const sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(40000, 40000)), bas(new THREE.Color(def.sky[1]).getHex(), { transparent: true, opacity: 0.7 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -300; group.add(sea);
  // ferne schwebende Inseln
  const fi = 18;
  const topG = keep(new THREE.CylinderGeometry(1, 1, 0.16, 10)), botG = keep(new THREE.ConeGeometry(1, 1, 10));
  const tops = new THREE.InstancedMesh(topG, lam(0xffffff), fi), bots = new THREE.InstancedMesh(botG, lam(def.cliff[0]), fi);
  for (let i = 0; i < fi; i++) {
    const a = i / fi * TAU + rand(-0.12, 0.12), r = def.R * rand(2.3, 3.5), s = rand(70, 190), y = rand(-60, 160);
    tmp.rotation.set(0, 0, 0);
    tmp.position.set(Math.cos(a) * r, y, Math.sin(a) * r); tmp.scale.set(s, s, s); tmp.updateMatrix(); tops.setMatrixAt(i, tmp.matrix);
    color.set(def.top); color.offsetHSL(rand(-0.03, 0.03), 0, rand(-0.05, 0.05)); tops.setColorAt(i, color);
    tmp.rotation.set(Math.PI, 0, 0); tmp.position.set(Math.cos(a) * r, y - s * 0.55, Math.sin(a) * r); tmp.scale.set(s, s * 1.1, s); tmp.updateMatrix(); bots.setMatrixAt(i, tmp.matrix);
  }
  group.add(tops, bots);
}

S.mini = null;
export function buildMini(def, pts) {
  let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
  for (const p of pts) { minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); minz = Math.min(minz, p.z); maxz = Math.max(maxz, p.z); }
  const MM = 112, sc = (MM - 12) / Math.max(maxx - minx, maxz - minz);
  const ox = (MM - (maxx - minx) * sc) / 2, oy = (MM - (maxz - minz) * sc) / 2;
  const img = document.createElement('canvas'); img.width = img.height = MM * 2;
  const mg = img.getContext('2d'); mg.scale(2, 2);
  mg.fillStyle = 'rgba(14,17,24,.62)'; mg.beginPath(); mg.roundRect ? mg.roundRect(0, 0, MM, MM, 14) : mg.rect(0, 0, MM, MM); mg.fill();
  mg.strokeStyle = 'rgba(255,255,255,.82)'; mg.lineWidth = 4; mg.lineJoin = 'round'; mg.beginPath();
  pts.forEach((p, i) => { const x = ox + (p.x - minx) * sc, y = oy + (p.z - minz) * sc; i ? mg.lineTo(x, y) : mg.moveTo(x, y); });
  mg.closePath(); mg.stroke();
  mg.fillStyle = '#ff4b3e';
  if (S.world.loop) { const p = pts[(S.world.loop.i0 + (S.world.loop.m >> 1)) % N]; mg.fillStyle = '#4fd8ff'; mg.beginPath(); mg.arc(ox + (p.x - minx) * sc, oy + (p.z - minz) * sc, 3.6, 0, TAU); mg.fill(); mg.fillStyle = '#ff4b3e'; }
  for (const g of S.world.gaps) { const p = pts[(g.i + 7) % N]; mg.beginPath(); mg.arc(ox + (p.x - minx) * sc, oy + (p.z - minz) * sc, 3.2, 0, TAU); mg.fill(); }
  mg.fillStyle = '#ffb02e';
  for (const el of S.world.dyn.els) { const p = pts[Math.round(el.iC) % N]; mg.beginPath(); mg.arc(ox + (p.x - minx) * sc, oy + (p.z - minz) * sc, 2.4, 0, TAU); mg.fill(); }
  S.mini = { img, MM, sc, ox, oy, minx, minz };
}
