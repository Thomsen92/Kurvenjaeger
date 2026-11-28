import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { initStunts, queueTrick, stepStunts, landStunts } from './stunts.js';
import { initNitro } from './nitro.js';

test('tricks require real flight and queue sequentially', () => {
  const c = { air: true, airTime: 0.1, steer: 0, fall: false, chute: false };
  initStunts(c);
  assert.equal(queueTrick(c, 1), false);
  c.airTime = 0.5;
  assert.equal(queueTrick(c, 1), true);
  assert.equal(queueTrick(c, 1.5), true);
  assert.equal(c.stuntQueue.length, 2);
  stepStunts(c, 0.1);
  assert.equal(c.stuntQueue.length, 1);
  assert.ok(c.stuntQ instanceof THREE.Quaternion);
});

test('double tap chooses a 360 and landing rewards only aligned tricks', () => {
  const c = { air: true, airTime: 0.5, steer: 0, brake: false, nitro: 0 };
  initNitro(c); c.nitro = 0; initStunts(c);
  queueTrick(c, 1);
  queueTrick(c, 1.2);
  assert.equal(c.stuntQueue[0]?.id, 'spin360');
  for (let i = 0; i < 120; i++) stepStunts(c, 0.016);
  const result = landStunts(c);
  assert.equal(result.clean, true);
  assert.ok(result.points > 0);
  assert.ok(c.nitro > 0);
});

test('incomplete inversion gives no reward', () => {
  const c = { air: true, airTime: 0.5, steer: 0, nitro: 0 };
  initNitro(c); c.nitro = 0; initStunts(c);
  queueTrick(c, 1);
  stepStunts(c, 0.1);
  const result = landStunts(c);
  assert.equal(result.clean, false);
  assert.equal(c.nitro, 0);
});
