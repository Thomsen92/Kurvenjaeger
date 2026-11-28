import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoss, stepBoss, damageBoss, bossAttackHits } from './boss-logic.js';

test('each boss telegraphs an attack, strikes, then recovers', () => {
  for (let index = 0; index < 3; index++) {
    const b = createBoss(index);
    stepBoss(b, 4, [{ x: 20, z: 30 }]);
    assert.equal(b.state, 'warn');
    assert.deepEqual([b.attack.x, b.attack.z], [20, 30]);
    stepBoss(b, 2, []);
    assert.equal(b.state, 'strike');
    stepBoss(b, 2, []);
    assert.equal(b.state, 'recover');
  }
});

test('one attack can hit multiple karts, once each', () => {
  const b = createBoss(0);
  b.state = 'strike'; b.attack = { id: 1, type: 'zone', x: 0, z: 0, r: 50 };
  const a = { x: 4, z: 4 }, c = { x: -4, z: 0 };
  assert.equal(bossAttackHits(b, a), true);
  assert.equal(bossAttackHits(b, c), true);
  assert.equal(bossAttackHits(b, a), false);
});

test('damage defeats boss and low health enrages it', () => {
  const b = createBoss(2);
  damageBoss(b, 750);
  assert.equal(b.angry, true);
  damageBoss(b, 1000);
  assert.equal(b.hp, 0);
  assert.equal(b.state, 'defeated');
});
