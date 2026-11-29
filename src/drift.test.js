import test from 'node:test';
import assert from 'node:assert/strict';
import { initDrift, stepDrift, abortDrift, driftTurnMul, driftSlipTarget, updateDriftAngle } from './drift.js';

const kart = () => { const c = { s: 120, steer: 1, drift: 0 }; initDrift(c); return c; };
const on = { brake: true, onGrass: false, air: false, ok: true };
const run = (c, t, o = on, dt = 0.05) => { const evs = []; for (let x = 0; x < t; x += dt) { const r = stepDrift(c, dt, o); if (r) evs.push(r.ev); } return evs; };

test('Drift startet nur bei Bremse, Lenken und Tempo', () => {
  let c = kart(); run(c, 0.2, { ...on, brake: false }); assert.equal(c.driftOn, false);
  c = kart(); c.steer = 0.2; run(c, 0.2); assert.equal(c.driftOn, false);
  c = kart(); c.s = 50; run(c, 0.2); assert.equal(c.driftOn, false);
  c = kart(); run(c, 0.2, { ...on, air: true }); assert.equal(c.driftOn, false);
  c = kart(); run(c, 0.2, { ...on, onGrass: true }); assert.equal(c.driftOn, false);
  c = kart(); assert.deepEqual(run(c, 0.1).slice(0, 1), ['start']); assert.equal(c.driftOn, true);
});

test('Stufen kommen nach 0,6 / 1,3 / 2,2 Sekunden', () => {
  const c = kart(); run(c, 0.5); assert.equal(c.driftLvl, 0);
  run(c, 0.2); assert.equal(c.driftLvl, 1);
  run(c, 0.7); assert.equal(c.driftLvl, 2);
  run(c, 1.0); assert.equal(c.driftLvl, 3);
});

test('Loslassen gibt den Boost der erreichten Stufe, ohne Stufe keinen', () => {
  let c = kart(); run(c, 0.3);
  assert.equal(stepDrift(c, 0.05, { ...on, brake: false }).ev, 'abort');
  c = kart(); run(c, 1.5);
  const r = stepDrift(c, 0.05, { ...on, brake: false });
  assert.equal(r.ev, 'boost'); assert.equal(r.lvl, 2); assert.equal(r.boost, 1.1);
  assert.equal(c.driftOn, false);
});

test('Abbruch (Luft, Treffer, Gras, zu langsam) gibt keinen Boost', () => {
  for (const mod of [{ air: true }, { ok: false }, { onGrass: true }]) {
    const c = kart(); run(c, 1.0);
    let r = null; for (let i = 0; i < 20 && !(r && r.ev === 'abort'); i++) r = stepDrift(c, 0.05, { ...on, ...mod });
    assert.equal(r.ev, 'abort'); assert.equal(r.boost, 0);
  }
  let c = kart(); run(c, 1.0); c.drift = 0; assert.equal(stepDrift(c, 0.05, on).ev, 'abort');
  c = kart(); run(c, 1.0); c.s = 40; assert.equal(stepDrift(c, 0.05, on).ev, 'abort');
  c = kart(); run(c, 1.0); assert.equal(abortDrift(c).ev, 'abort'); assert.equal(abortDrift(c), null);
});

test('Sperre nach dem Drift verhindert Antippen', () => {
  const c = kart(); run(c, 0.7); stepDrift(c, 0.05, { ...on, brake: false });
  run(c, 0.2); assert.equal(c.driftOn, false);
  run(c, 0.3); assert.equal(c.driftOn, true);
});

test('Driftwinkel folgt dem tatsächlichen Unterschied zwischen Nase und Fahrtrichtung', () => {
  const c = kart(); run(c, 0.1);
  c.a = 0.4; c.vx = 120; c.vz = 0;
  updateDriftAngle(c, 1);
  assert.ok(c.driftAng > 0.3);
  c.vx = 120 * Math.cos(0.4); c.vz = 120 * Math.sin(0.4);
  updateDriftAngle(c, 1);
  assert.ok(Math.abs(c.driftAng) < 0.01);
});

test('Driftwinkel bleibt beim Gegenlenken vorzeichenrichtig und klingt nach dem Drift ab', () => {
  const c = kart(); c.steer = -1; run(c, 0.1);
  c.a = -0.35; c.vx = 120; c.vz = 0;
  updateDriftAngle(c, 1);
  assert.ok(c.driftAng < -0.3);
  c.steer = 1; c.a = -0.15;
  updateDriftAngle(c, 1);
  assert.ok(c.driftAng < -0.1);
  stepDrift(c, 0.05, { ...on, brake: false });
  c.vx = 120 * Math.cos(c.a); c.vz = 120 * Math.sin(c.a);
  updateDriftAngle(c, 1);
  assert.ok(Math.abs(c.driftAng) < 0.01);
});

test('Lenkfaktor ist stetig', () => {
  const c = kart(); c.driftDir = 1;
  c.steer = 1; assert.ok(Math.abs(driftTurnMul(c) - 1.25) < 1e-9);
  c.steer = 0; assert.equal(driftTurnMul(c), 1);
  c.steer = -1; assert.ok(Math.abs(driftTurnMul(c) - 0.9) < 1e-9);
});

test('Drift startet bereits bei Tempo 60 und 0,3 Lenkung', () => {
  const c = kart(); c.s = 60; c.steer = 0.3;
  assert.equal(stepDrift(c, 0.05, on).ev, 'start');
});

test('Drift startet bei sofortiger Lenkeingabe trotz geglätteter Lenkung', () => {
  const c = kart(); c.s = 60; c.steer = 0;
  assert.equal(stepDrift(c, 0.05, { ...on, steerIntent: -1 }).ev, 'start');
  assert.equal(c.driftDir, -1);
});

test('Fahrtrichtungsziel reagiert auf Gegenlenken, ohne die Driftseite zu wechseln', () => {
  const c = kart(); run(c, 0.1);
  const inward = driftSlipTarget(c);
  c.steer = -1;
  const outward = driftSlipTarget(c);
  assert.ok(inward > outward);
  assert.ok(outward > 0);
});
