import * as THREE from 'three';
import { CHARS, KARTS, TRACKS, CHAR_SKINS, KART_SKINS } from './data.js';
import { S } from './state.js';
import { $, rand, angDiff, N } from './util.js';
import { buildWorld } from './world.js';
import { bananas, carsGroup, rockets, makeCarMesh } from './karts.js';
import { stats, placeCar, resetRace, locate } from './cars.js';
import { hit, freezeCar } from './items.js';
import { startRace } from './flow.js';
import { joinRoomP2P } from './room.js';
import { stepRemoteDrift } from './drift.js';
import { driftFx } from './fx.js';
import { dynRemoteBreak } from './dynamic.js';
import { damageBoss } from './boss-logic.js';

/* ---------- Mehrspieler (Raum-Code, Live-Position der Mitspieler) ---------- */
export const mp = { nr: null, code: '', on: false, active: false, round: 0, seen: {}, acc: 0, pending: null, unsub: [], last: '', creator: false, max: 8, busy: false, onChange: null };
export const MP_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const mpName = () => (S.name || 'Fahrer').trim().slice(0, 12) || 'Fahrer';
/* Gastgeber ist zuerst der Ersteller des Raums, sonst der kleinste Peer-Id */
export function mpPeers() { return mp.nr ? mp.nr.peers().filter(p => p.kind === 'viewer' && p.presence && p.presence.n).sort((a, b) => ((b.presence.c | 0) - (a.presence.c | 0)) || (a.peer < b.peer ? -1 : 1)) : []; }
export const mpIsHost = () => { const ps = mpPeers(); return !!(ps.length && ps[0].isMe && ps[0].sameTab); };
export const mpMax = () => { const ps = mpPeers(); return ps.length ? Math.max(2, Math.min(8, ps[0].presence.mx | 0 || 8)) : mp.max; };
export function mpRender() { if (mp.onChange) mp.onChange(); }
export function mpLobbyPresence() {
  if (!mp.on) return;
  const d = { n: mpName(), ch: S.selChar, sk: S.selSkin, kt: S.selKart, pk: S.selPaint, cs: S.selCos | 0, tr: S.selTrack, bm: S.mode === 'boss' ? 1 : 0, go: mp.round, c: mp.creator ? 1 : 0, mx: mp.creator ? mp.max : 0 };
  const j = JSON.stringify(d); if (j === mp.last) return; mp.last = j;
  mp.nr.presence(d).catch(() => {});
}
export function mpOnPeers() {
  mpRender();
  const ps = mpPeers(); if (!ps.length) return;
  const h = ps[0], g = h.presence.go | 0;
  if (mp.seen[h.peer] === undefined) { mp.seen[h.peer] = g; return; }
  if (g > mp.seen[h.peer]) {
    mp.seen[h.peer] = g;
    const me = ps.find(p => p.isMe && p.sameTab);
    if (!(h.isMe && h.sameTab) && S.state !== 'count' && S.state !== 'race' && h.presence.ids && me && h.presence.ids.includes(me.peer)) mpStart(h.presence.ids, h.presence.tr | 0, !!h.presence.bm);
  }
}
export async function mpJoin(code, creator, max) {
  code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (code.length < 4) return 'Der Code braucht mindestens 4 Zeichen.';
  if (mp.busy) return '';
  mp.busy = true;
  try { localStorage.setItem('kj-name', mpName()); } catch (e) {}
  try { mp.nr = await joinRoomP2P('kj-' + code.toLowerCase()); } catch (e) { mp.busy = false; return 'Raum konnte nicht geöffnet werden.'; }
  mp.busy = false;
  mp.on = true; mp.code = code; mp.seen = {}; mp.round = 0; mp.last = ''; mp.creator = !!creator; mp.max = max || 8;
  mp.unsub.push(mp.nr.onPeers(mpOnPeers, () => {})); mp.unsub.push(mp.nr.on('fx', mpOnFx, () => {}));
  mpLobbyPresence(); mpRender();
  return '';
}
export function mpCreate(max) { let c = ''; for (let i = 0; i < 4; i++) c += MP_ALPHA[Math.floor(Math.random() * MP_ALPHA.length)]; return mpJoin(c, true, max); }
export async function mpLeave() {
  for (const u of mp.unsub) u(); mp.unsub = [];
  try { if (mp.nr) await mp.nr.leave(); } catch (e) {}
  mp.nr = null; mp.on = false; mp.active = false; mp.code = ''; mp.creator = false; mp.last = ''; mpRender();
}
export function mpFx(d) { if (mp.active && mp.nr) mp.nr.emit('fx', d).catch(() => {}); }
export function mpOnFx(m) {
  const d = m.data; if (!d || m.isMe || !mp.active || !S.player || (S.state !== 'race' && S.state !== 'finish')) return;
  if (d.k === 'brk') { if (isFinite(d.id)) dynRemoteBreak(d.id | 0); return; }
  if (d.k === 'ban') { const b = bananas.find(q => q.life <= 0); if (b && isFinite(d.x) && isFinite(d.z)) { b.life = 28; b.age = 0; b.owner = null; b.x = +d.x; b.z = +d.z; b.m.visible = true; b.m.position.set(b.x, 3, b.z); } return; }
  if (d.k === 'bolt') { if (S.player.shield > 0) { S.player.shield = 0; S.player.inv = 0.6; } else if (!S.player.fall) { S.player.slow = 3; S.player.spin = Math.max(S.player.spin, 0.5); S.player.s *= 0.5; S.flashT = 0.35; } return; }
  if (d.k === 'bossDamage') { if (S.bossMode && mpIsHost() && S.boss && Number.isFinite(d.amount)) damageBoss(S.boss, Math.min(120, Math.max(0, d.amount))); return; }
  if (d.k === 'bossHit') { if (S.bossMode && mpIsHost()) mp.lastBossHit = d.id | 0; return; }
  if (d.to !== S.player.peer) return;
  if (d.k === 'hit') hit(S.player); else if (d.k === 'ice') freezeCar(S.player);
  else if (d.k === 'ink') { if (S.player.shield > 0) { S.player.shield = 0; S.player.inv = 0.6; } else { S.player.ink = 4.5; S.inkBlobs = []; for (let k = 0; k < 9; k++) S.inkBlobs.push({ x: rand(0.1, 0.9), y: rand(0.15, 0.85), r: rand(0.12, 0.26) }); } }
}
export function mpHostGo() {
  const ps = mpPeers(); if (ps.length < 2 || !(ps[0].isMe && ps[0].sameTab)) return;
  const ids = ps.slice(0, mpMax()).map(p => p.peer); mp.round++; mp.last = '';
  mp.seen[ps[0].peer] = mp.round;
  mp.nr.presence({ n: mpName(), ch: S.selChar, sk: S.selSkin, kt: S.selKart, pk: S.selPaint, cs: S.selCos | 0, tr: S.selTrack, bm: S.mode === 'boss' ? 1 : 0, ids, go: mp.round, c: mp.creator ? 1 : 0, mx: mp.creator ? mp.max : 0 }).catch(() => {});
  mp.last = '';
  mpStart(ids, S.selTrack, S.mode === 'boss');
}
export function mpStart(ids, tr, boss = false) { mp.pending = { ids, tr: Math.max(0, Math.min(TRACKS.length - 1, tr)), boss }; startRace(); }
export function mpBuildCars(pen) {
  if (pen.tr !== S.selTrack) { S.selTrack = pen.tr; buildWorld(TRACKS[pen.tr]); }
  for (const c of S.cars) carsGroup.remove(c.mesh);
  for (const b of bananas) { b.life = 0; b.m.visible = false; }
  for (const r of rockets) { r.life = 0; r.m.visible = false; r.iceM.visible = false; }
  S.cars = []; S.humans = []; S.player = null; S.mode = pen.boss ? 'boss' : 'mp'; S.bossOnline = !!pen.boss; S.gridN = pen.ids.length; const ps = mp.nr.peers();
  for (const id of pen.ids) {
    const p = ps.find(q => q.peer === id); if (!p || !p.presence || !p.presence.n) continue;
    const r = p.presence, me = p.isMe && p.sameTab, ch = CHARS[r.ch | 0] || CHARS[0], kart = KARTS[r.kt | 0] || KARTS[0];
    const o = { name: me ? 'Du' : String(r.n).slice(0, 12), skill: 1, kart, ch, isPlayer: me, pi: 0, driftN: 0, jumpN: 0, remote: !me, peer: id, sk: Math.max(0, Math.min(CHAR_SKINS[ch.id].length - 1, r.sk | 0)), pk: Math.max(0, Math.min(KART_SKINS[kart.id].length - 1, r.pk | 0)), cs: Math.max(0, Math.min(6, r.cs | 0)) };
    const slot = S.cars.length, c = Object.assign({ mesh: makeCarMesh(o.kart, o.ch, o.sk, o.pk, o.cs), slot, st: stats(o.kart, o.ch) }, o);
    placeCar(c, slot); S.cars.push(c); carsGroup.add(c.mesh); if (me) { S.player = c; S.humans = [c]; }
  }
  if (!S.player) { resetRace(); return; }
  S.raceT = 0; S.finishWait = 0; mp.active = true; mp.acc = 0;
}
export function mpRemote(c, dt) {
  const p = mp.nr && mp.nr.peers().find(q => q.peer === c.peer);
  if (!p) { c.left = true; return; }
  const r = p.presence; if (r.x === undefined) return;
  const k = Math.min(1, dt * 10);
  if (Math.hypot(r.x - c.x, r.z - c.z) > 150) { c.x = r.x; c.z = r.z; } else { c.x += (r.x - c.x) * k; c.z += (r.z - c.z) * k; }
  c.a += angDiff(r.a, c.a) * k; c.y += ((r.y || 0) - c.y) * k;
  locate(c);
  const fl = r.fl | 0;
  c.s = r.s || 0; c.steer = r.st || 0; if (typeof r.p === 'number') c.prog = r.p; c.lap = Math.max(0, Math.floor(c.prog / N));
  c.air = !!(fl & 1); c.chute = !!(fl & 2); c.feather = !!(fl & 4); c.boost = fl & 8 ? 1 : 0; c.fall = !!(fl & 16); c.shield = fl & 32 ? 9 : 0; c.freeze = fl & 64 ? 1 : 0; c.spin = fl & 128 ? 1 : 0;
  c.onPlat = !c.fall && !(fl & 256); c.nitroOn = !!(fl & 512); stepRemoteDrift(c, dt, !!(fl & 1024) && !c.air, (fl >> 11) & 3); driftFx(c, dt); c.pitch = r.pt || 0; c.inv = 0; c.spinAng = c.spin > 0 ? c.spinAng + dt * 11 : 0;
  if (Array.isArray(r.q) && r.q.length === 4) {
    const q = new THREE.Quaternion(...r.q.map(v => v / 127)).normalize();
    c.stuntQ.slerp(q, k);
  }
  c.finished = (r.f || 0) > 0; c.finishT = r.f || 0;
  c.vx = Math.cos(c.a) * c.s; c.vz = Math.sin(c.a) * c.s;
}
export function mpSend(dt) {
  if (!mp.active || !mp.nr || !S.player) return;
  mp.acc += dt; if (mp.acc < 0.066) return; mp.acc = 0;
  const p = S.player, f1 = v => Math.round(v * 10) / 10;
  const fl = (p.air ? 1 : 0) | (p.chute ? 2 : 0) | (p.feather ? 4 : 0) | (p.boost > 0 ? 8 : 0) | (p.fall ? 16 : 0) | (p.shield > 0 ? 32 : 0) | (p.freeze > 0 ? 64 : 0) | (p.spin > 0 ? 128 : 0) | (p.loop ? 256 : 0) | (p.nitroOn ? 512 : 0) | (p.driftOn ? 1024 : 0) | ((p.driftLvl | 0) << 11);
  const q = p.stuntQ;
  const bs = S.bossMode && mpIsHost() && S.boss ? { hp: S.boss.hp, state: S.boss.state, timer: f1(S.boss.timer), seq: S.boss.seq, angry: S.boss.angry, attack: S.boss.attack, loss: !!S.bossLoss } : undefined;
  mp.nr.presence({ x: f1(p.x), z: f1(p.z), a: Math.round(p.a * 100) / 100, y: f1(p.y), s: Math.round(p.s), st: Math.round(p.steer * 100) / 100, pt: Math.round(p.pitch * 100) / 100, p: f1(p.prog), f: p.finished ? Math.round(p.finishT * 100) / 100 : 0, fl, q: [q.x, q.y, q.z, q.w].map(v => Math.round(v * 127)), bs, dc: S.world.dyn ? Math.round(S.world.dyn.t * 100) / 100 : 0 }).catch(() => {});
}
export function mpSyncBoss() {
  const h = mpPeers()[0], r = h && h.presence && h.presence.bs;
  if (!r || !S.boss || !Number.isFinite(r.hp)) return;
  Object.assign(S.boss, { hp: Math.max(0, r.hp), state: r.state, timer: r.timer, seq: r.seq | 0, angry: !!r.angry, attack: r.attack || null });
  S.bossLoss = !!r.loss;
}
