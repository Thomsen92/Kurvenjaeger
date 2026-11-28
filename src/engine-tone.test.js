import test from 'node:test';
import assert from 'node:assert/strict';
import { engineTone } from './engine-tone.js';

test('motor idles quietly, rises with speed and boost, and silences outside a race', () => {
  const idle = engineTone(0, true, false);
  const fast = engineTone(1, true, false);
  const boosted = engineTone(1, true, true);
  assert.ok(idle.volume > 0);
  assert.ok(fast.frequency > idle.frequency);
  assert.ok(fast.volume > idle.volume);
  assert.ok(boosted.frequency > fast.frequency);
  assert.ok(boosted.cutoff > fast.cutoff);
  assert.ok(idle.volume <= 0.02);
  assert.ok(boosted.volume <= 0.06);
  assert.equal(engineTone(0.5, false, false).volume, 0);
  assert.deepEqual(engineTone(99, true, false), engineTone(1.25, true, false));
});
