import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveKartPair } from './kart-collision.js';

const kart = (x, z, vx, vz, mass = 1) => ({ x, z, vx, vz, a: 0, s: vx, st: { mass } });

test('frontaler Kontakt trennt Karts und verteilt den Stoß nach Gewicht', () => {
  const a = kart(0, 0, 90, 0, 1), b = kart(19, 0, 0, 0, 2);
  const impact = resolveKartPair(a, b);
  assert.ok(impact > 80);
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= 22 - 1e-6);
  assert.ok(Math.abs(a.vx - 90) > Math.abs(b.vx));
  assert.ok(b.vx > 0);
});

test('seitlicher Kontakt gibt einen Querimpuls ohne extreme Geschwindigkeiten', () => {
  const a = kart(0, 0, 90, 10), b = kart(15, 12, 20, -20);
  const impact = resolveKartPair(a, b);
  assert.ok(impact > 0);
  assert.ok(Math.abs(a.vz - 10) > 1);
  assert.ok(Math.hypot(a.vx, a.vz) < 130);
});

test('deckungsgleiche Karts werden stabil getrennt', () => {
  const a = kart(0, 0, 20, 0), b = kart(0, 0, 0, 0);
  resolveKartPair(a, b);
  assert.ok(Number.isFinite(a.x) && Number.isFinite(b.x));
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= 22 - 1e-6);
});

test('ferne Karts bleiben unverändert', () => {
  const a = kart(0, 0, 20, 0), b = kart(30, 0, 0, 0);
  assert.equal(resolveKartPair(a, b), 0);
  assert.equal(a.x, 0);
});
