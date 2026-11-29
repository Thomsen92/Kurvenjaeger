import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseDuckPatrols, advanceDuck } from './duck-traffic.js';

test('Enten fahren ausschließlich im tiefen Teil der Unterwasserbahn', () => {
  const section = { start: 200, length: 260, type: 'water' };
  const patrols = chooseDuckPatrols(section, 10);
  assert.ok(patrols.length >= 3);
  for (const p of patrols) {
    assert.ok(p.start >= section.start + section.length * 0.2);
    assert.ok(p.end <= section.start + section.length * 0.8);
    assert.ok(p.idx >= p.start && p.idx <= p.end);
    assert.equal(p.dir, -1);
  }
  assert.deepEqual(chooseDuckPatrols(null, 10), []);
});

test('Ente kommt entgegen, wendet ohne Sprung und schwimmt zurück', () => {
  const duck = { start: 100, end: 130, idx: 104, speed: 40, dir: -1 };
  advanceDuck(duck, 1, 10);
  assert.equal(duck.idx, 100);
  assert.equal(duck.dir, 1);
  advanceDuck(duck, 2, 10);
  assert.equal(duck.idx, 108);
  assert.equal(duck.dir, 1);
  advanceDuck(duck, 6, 10);
  assert.ok(duck.idx >= 100 && duck.idx <= 130);
  assert.equal(duck.dir, -1);
});
