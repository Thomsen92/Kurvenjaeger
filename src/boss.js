import { S } from './state.js';
import { createBoss, stepBoss, bossAttackHits, damageBoss, BOSSES } from './boss-logic.js';
import { awardNitro } from './nitro.js';
import { banner } from './input.js';
import { sfx } from './audio.js';

export function initBoss() {
  S.boss = S.bossMode ? createBoss(S.selTrack) : null;
  S.bossWin = false;
  S.bossLoss = false;
  for (const c of S.cars) c.bossItemCd = {};
}

export function attackBoss(amount, send) {
  if (!S.boss || S.boss.state === 'defeated') return;
  if (send) send({ k: 'bossDamage', amount: Math.min(120, amount) });
  else damageBoss(S.boss, amount);
}

export function bossTick(dt, host, send) {
  const b = S.boss; if (!b || S.state !== 'race') return;
  const before = b.state, seq = b.seq;
  if (host) stepBoss(b, dt, S.cars);
  if (host && b.seq !== seq) sfx.play('bossWarn');
  if (b.state === 'strike' && before !== 'strike') sfx.play('bossAttack');
  for (const c of S.cars) {
    if (c.remote || !c.isPlayer) continue;
    if (bossAttackHits(b, c)) {
      if (c.shield > 0) c.shield = 0;
      else if (b.attack.type === 'zone' || b.attack.type === 'obstacle') c.slow = Math.max(c.slow, b.angry ? 4 : 2.6);
      else c.spin = Math.max(c.spin, b.angry ? 1.8 : 1.2);
      sfx.play('hit');
      if (c === S.player) banner('Boss-Angriff!', b.attack.type === 'zone' ? 'Gefahrenzone' : 'Ausweichen!', 'show');
      if (!host && send) send({ k: 'bossHit', id: b.attack.id });
    }
    for (const item of S.world.bossItems || []) {
      if (c.air || c.fall || (c.bossItemCd[item.id] || 0) > S.raceT) continue;
      const dx = c.x - item.x, dz = c.z - item.z;
      if (dx * dx + dz * dz < 20 * 20) {
        c.bossItemCd[item.id] = S.raceT + 9;
        attackBoss(85, host ? null : send);
        awardNitro(c, 12);
        if (c === S.player) banner('Boss-Treffer!', '+12 % Nitro', 'show');
        sfx.play('bossHit');
      }
    }
    if (c.nitroOn && b.state === 'recover' && c.s > 100) {
      c.bossNitroAcc = (c.bossNitroAcc || 0) + dt * 2.5;
      if (c.bossNitroAcc >= 1) { attackBoss(c.bossNitroAcc, host ? null : send); c.bossNitroAcc = 0; }
    }
  }
  if (b.hp <= 0 && !S.bossWin) {
    S.bossWin = true; S.state = 'finish'; S.finishWait = 2.4;
    for (const c of S.cars) { c.finished = true; c.finishT = S.raceT; }
    sfx.play('bossWin'); banner(BOSSES[b.index].name + ' besiegt!', 'Sieg!', 'stay');
  } else if (host && !S.bossLoss && S.cars.filter(c => c.isPlayer || c.remote).every(c => c.finished || c.left)) {
    S.bossLoss = true; S.state = 'finish'; S.finishWait = 2.4;
    banner('Boss entkommen', 'Beim nächsten Mal!', 'stay');
  } else if (!host && S.bossLoss) {
    S.state = 'finish'; S.finishWait = 2.4;
  }
}
