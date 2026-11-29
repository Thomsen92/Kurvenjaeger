import test from 'node:test';
import assert from 'node:assert/strict';
import { TRAVEL_SCALE, travelStep } from './travel.js';

test('Kart legt bei gleichem angezeigten Tempo etwas mehr Strecke zurück', () => {
  assert.ok(TRAVEL_SCALE > 1.1 && TRAVEL_SCALE < 1.25);
  assert.equal(travelStep(100, 1), 100 * TRAVEL_SCALE);
  assert.equal(travelStep(0, 1), 0);
});

test('Lenkung skaliert mit Wegtempo und Rückwärtsfahrt bleibt möglich', () => {
  assert.equal(travelStep(-25, 0.5), -12.5 * TRAVEL_SCALE);
  assert.equal(travelStep(2, 0.1), 0.2 * TRAVEL_SCALE);
});
