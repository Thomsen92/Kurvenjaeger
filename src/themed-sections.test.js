import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseSection, sectionContains, sectionSurface, sectionDepth } from './themed-sections.js';

test('Sonderabschnitt liegt außerhalb von Sprüngen und Hindernissen', () => {
  const n = 200, near = new Uint8Array(n), avoid = new Uint8Array(n), gap = new Uint8Array(n);
  near.fill(1, 60, 85); avoid.fill(1, 110, 130); gap.fill(1, 150, 165);
  const section = chooseSection({ near, avoid, gap, turn: Array(n).fill(0.1) }, 18);
  assert.ok(section);
  for (let i = section.start; i < section.start + section.length; i++) {
    assert.equal(near[i] + avoid[i] + gap[i], 0);
    assert.equal(sectionContains(section, i), true);
  }
  assert.equal(sectionContains(section, section.start - 1), false);
});

test('Wasser, Schlamm und Sirup haben eigene Fahreigenschaften', () => {
  assert.deepEqual(sectionSurface('water'), { speed: 0.82, accel: 0.8, grip: 0.54, color: 0xbfeeff });
  assert.ok(sectionSurface('mud').speed < sectionSurface('water').speed);
  assert.ok(sectionSurface('syrup').grip < sectionSurface('water').grip);
});

test('Wasserbahn taucht ab, bleibt unten und steigt wieder auf', () => {
  const section = { start: 100, length: 160, type: 'water' };
  assert.equal(sectionDepth(section, 100), 0);
  assert.ok(sectionDepth(section, 112) < -10);
  assert.equal(sectionDepth(section, 140), -55);
  assert.equal(sectionDepth(section, 220), -55);
  assert.ok(sectionDepth(section, 250) > -55);
  assert.equal(sectionDepth(section, 260), 0);
  assert.equal(sectionDepth(section, 99), 0);
});

test('Wasserabschnitt bevorzugt freie Kurven statt einer Geraden', () => {
  const n = 300, near = new Uint8Array(n), avoid = new Uint8Array(n), gap = new Uint8Array(n);
  const turn = Array(n).fill(0.02);
  for (let i = 160; i < 230; i++) turn[i] = 0.4;
  const section = chooseSection({ near, avoid, gap, turn }, 60, true);
  assert.ok(section.start >= 155 && section.start <= 165);
  assert.equal(section.length, 60);
});
