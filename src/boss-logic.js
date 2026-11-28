export const BOSSES = [
  { id: 'cow', name: 'Riesen-Kuh', personality: 'Stur und laut', color: 0xf5f1e9, accent: 0x292d38, attacks: ['projectile', 'slam', 'obstacle', 'zone'] },
  { id: 'bear', name: 'Gummibär', personality: 'Zappelig und zuckersüß', color: 0xff5aa5, accent: 0xffd55b, attacks: ['zone', 'projectile', 'slam', 'obstacle'] },
  { id: 'duck', name: 'Riesen-Ente', personality: 'Frech und planschsüchtig', color: 0xffdf36, accent: 0xff8a24, attacks: ['slam', 'zone', 'projectile', 'obstacle'] }
];

export function createBoss(index) {
  return { index: Math.max(0, Math.min(2, index | 0)), hp: 1000, maxHp: 1000, state: 'watch', timer: 3, seq: 0, attack: null, angry: false };
}

export function stepBoss(b, dt, targets) {
  if (b.state === 'defeated') return;
  b.angry = b.hp <= 300;
  b.timer -= dt;
  if (b.timer > 0) return;
  if (b.state === 'watch' || b.state === 'recover') {
    const t = targets.find(c => !c.fall && !c.finished) || targets[0] || { x: 0, z: 0 };
    const type = BOSSES[b.index].attacks[b.seq % 4];
    b.attack = { id: ++b.seq, type, x: t.x, z: t.z, a: t.a || 0, r: type === 'zone' ? 56 : type === 'slam' ? 52 : type === 'obstacle' ? 44 : 34 };
    b.state = 'warn'; b.timer = b.angry ? 0.85 : 1.5;
  } else if (b.state === 'warn') { b.state = 'strike'; b.timer = b.angry ? 1.25 : 1; }
  else if (b.state === 'strike') { b.state = 'recover'; b.timer = b.angry ? 1.15 : 2.4; }
}

export function damageBoss(b, amount) {
  if (!b || b.state === 'defeated') return 0;
  const damage = Math.min(b.hp, Math.max(0, amount) * (b.state === 'recover' ? 1.5 : 1));
  b.hp -= damage;
  b.angry = b.hp <= 300;
  if (b.hp <= 0) { b.hp = 0; b.state = 'defeated'; b.timer = 0; }
  return damage;
}

export function bossAttackHits(b, c) {
  if (!b || b.state !== 'strike' || !b.attack || c.fall || c.finished || c.bossLastAttack === b.attack.id) return false;
  const a = b.attack, dx = c.x - a.x, dz = c.z - a.z;
  if (dx * dx + dz * dz > a.r * a.r) return false;
  c.bossLastAttack = a.id;
  return true;
}
