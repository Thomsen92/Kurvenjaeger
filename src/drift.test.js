import test from 'node:test';
import assert from 'node:assert/strict';
import { initDrift, stepDrift, abortDrift, driftTurnMul } from './drift.js';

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

test('Winkel folgt Richtung, bleibt über dem Minimum und fällt am Ende ab', () => {
  const c = kart(); c.steer = -1; run(c, 1.0);
  assert.equal(c.driftDir, -1); assert.ok(c.driftAng < -0.4);
  c.steer = 1; run(c, 1.0); assert.ok(c.driftAng <= -0.11, 'Gegenlenken endet den Drift nicht');
  stepDrift(c, 0.05, { ...on, brake: false }); run(c, 1.0, { ...on, brake: false }); assert.ok(Math.abs(c.driftAng) < 0.01);
});

test('Lenkfaktor ist stetig', () => {
  const c = kart(); c.driftDir = 1;
  c.steer = 1; assert.ok(Math.abs(driftTurnMul(c) - 1.35) < 1e-9);
  c.steer = 0; assert.equal(driftTurnMul(c), 1);
  c.steer = -1; assert.ok(Math.abs(driftTurnMul(c) - 0.8) < 1e-9);
});
