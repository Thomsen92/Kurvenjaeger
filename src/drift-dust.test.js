import test from 'node:test';
import assert from 'node:assert/strict';
import { driftDustCount } from './drift-dust.js';

test('Cartoon-Staub erscheint sofort und danach in gleichmäßigen Abständen', () => {
  const c = {};
  assert.equal(driftDustCount(c, 0.02, true), 1);
  assert.equal(driftDustCount(c, 0.04, true), 0);
  assert.equal(driftDustCount(c, 0.04, true), 1);
  assert.equal(driftDustCount(c, 0.18, true), 2);
});

test('Staub stoppt sofort und startet nach einer Driftpause wieder mit einer Wolke', () => {
  const c = {};
  driftDustCount(c, 0.02, true);
  assert.equal(driftDustCount(c, 0.05, false), 0);
  assert.equal(driftDustCount(c, 0.02, true), 1);
});

test('Ein langer Frame erzeugt keinen Partikelstau', () => {
  const c = {};
  assert.ok(driftDustCount(c, 2, true) <= 3);
  assert.equal(driftDustCount(c, 0.01, true), 0);
});
