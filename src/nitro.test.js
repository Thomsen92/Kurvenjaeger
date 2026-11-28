import test from 'node:test';
import assert from 'node:assert/strict';
import { initNitro, tickNitro, awardNitro, driftNitro } from './nitro.js';

test('Nitro starts full and requires ten percent to activate', () => {
  const c = {};
  initNitro(c);
  assert.equal(c.nitro, 100);
  c.nitro = 9;
  tickNitro(c, 0.1, true);
  assert.equal(c.nitroOn, false);
  c.nitro = 10;
  tickNitro(c, 0.1, true);
  assert.equal(c.nitroOn, true);
  assert.ok(c.nitro < 10);
  tickNitro(c, 0.1, false);
  assert.equal(c.nitroOn, false);
});

test('Nitro drains at idle and ends at empty', () => {
  const c = {};
  initNitro(c);
  c.nitro = 10;
  tickNitro(c, 1, true);
  assert.equal(c.nitro, 0);
  assert.equal(c.nitroOn, false);
});

test('drift rewards need duration and cannot be farmed in one window', () => {
  const c = {};
  initNitro(c);
  c.nitro = 0;
  assert.equal(driftNitro(c, 0.3), 0);
  assert.ok(driftNitro(c, 1.2) > 0);
  assert.equal(driftNitro(c, 1.2), 0);
  tickNitro(c, 1, false);
  for (let i = 0; i < 20; i++) { driftNitro(c, 1.2); tickNitro(c, 0.6, false); }
  assert.ok(c.nitro <= 45);
});

test('awards cap at one hundred percent', () => {
  const c = {};
  initNitro(c);
  assert.equal(awardNitro(c, 50), 0);
  c.nitro = 90;
  assert.equal(awardNitro(c, 30), 10);
  assert.equal(c.nitro, 100);
});
