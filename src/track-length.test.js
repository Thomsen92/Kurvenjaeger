import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TRACKS, ROAD_HALF } from './data.js';

const perimeter = def => {
  const count = 2000;
  const point = i => {
    const t = i / count * Math.PI * 2;
    const r = def.R * def.f(t);
    return [Math.cos(t) * r, Math.sin(t) * r];
  };
  let length = 0;
  for (let i = 0; i < count; i++) {
    const [x, z] = point(i), [nx, nz] = point(i + 1);
    length += Math.hypot(nx - x, nz - z);
  }
  return length;
};

test('jede Rennstrecke hat eine deutlich längere Runde', () => {
  for (const track of TRACKS) {
    assert.ok(perimeter(track) > 12500, `${track.name} ist noch zu kurz`);
  }
});

test('jede Strecke enthält mehrere enge, aber fahrbare Driftkurven', () => {
  const N = 2000, M = 64, tau = Math.PI * 2;
  for (const track of TRACKS) {
    const controls = Array.from({ length: M }, (_, i) => {
      const t = i / M * tau, r = track.R * track.f(t);
      return new THREE.Vector3(Math.cos(t) * r, 0, Math.sin(t) * r);
    });
    const pts = new THREE.CatmullRomCurve3(controls, true, 'centripetal').getSpacedPoints(N);
    const headings = Array.from({ length: N }, (_, i) => {
      const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N];
      return Math.atan2(b.z - a.z, b.x - a.x);
    });
    let length = 0;
    for (let i = 0; i < N; i++) length += pts[i].distanceTo(pts[(i + 1) % N]);
    const sharp = [];
    let minRadius = Infinity;
    for (let i = 0; i < N; i++) {
      const angle = headings[(i + 10) % N] - headings[(i - 10 + N) % N];
      const turn = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
      const radius = turn > 0.001 ? 20 * length / N / turn : Infinity;
      minRadius = Math.min(minRadius, radius);
      if (radius < 160) sharp.push(i);
    }
    let corners = 0, last = -100;
    for (const i of sharp) { if (i - last > 20) corners++; last = i; }
    assert.ok(corners >= 6, `${track.name}: nur ${corners} enge Kurven`);
    assert.ok(sharp.length / N > 0.043, `${track.name}: zu kurze Driftabschnitte`);
    assert.ok(minRadius > ROAD_HALF + 8, `${track.name}: Kurve zu eng für die Fahrbahnbreite`);
  }
});
