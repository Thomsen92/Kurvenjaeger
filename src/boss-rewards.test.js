import test from 'node:test';
import assert from 'node:assert/strict';

test('boss victory unlocks its own rewards once and persists progress by slot', async () => {
  const written = new Map();
  globalThis.localStorage = {
    getItem: key => written.get(key) || null,
    setItem: (key, value) => written.set(key, value),
    removeItem: key => written.delete(key)
  };
  const { grantBossVictory, profiles, useSlot, isUnlocked } = await import('./save.js');
  const first = grantBossVictory(2, 1);
  assert.deepEqual(first, ['char:gummi', 'kart:bonbon', 'skin:anna:3', 'cos:sweet']);
  assert.deepEqual(grantBossVictory(2, 1), []);
  assert.equal(profiles[2].bossProgress[1], 2);
  assert.equal(JSON.parse(written.get('kurvenjaeger-save-v2-p2')).bossProgress[1], 2);
  useSlot(2);
  assert.equal(isUnlocked('char:gummi'), true);
  useSlot(0);
  assert.equal(isUnlocked('char:gummi'), false);
});
