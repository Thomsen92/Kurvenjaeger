import { MOD_NAMES, CHARS, CHAR_SKINS, KARTS, KART_SKINS, TRACKS, hx } from './data.js';
import { S } from './state.js';
import { $, lsGet, fmt, clamp } from './util.js';
import { buildWorld } from './world.js';
import { resetRace } from './cars.js';
import { mp, mpPeers, mpHostGo, mpIsHost, mpMax, mpCreate, mpJoin, mpLeave, mpLobbyPresence, MP_ALPHA } from './multiplayer.js';
import { startRace, toMenu, toTrackSelect, update } from './flow.js';
import { draw } from './draw.js';
import { updateHud } from './hud.js';
import { thumb, setStage, setPreview, clearPreview } from './preview.js';
import { save, slot as pslot, profiles, useSlot, resetSave, charOk, kartOk, skinOk, paintOk, cosOk, COSMETICS, unlockHint, ruleOf, levelName, progressOf, DIFF_NAMES } from './save.js';
import { rankCardHtml, rewardListHtml } from './rank.js';
import { cloudOn, acct, news, signUp, signIn, signOut, onCloud } from './cloud.js';
import { openAdmin } from './admin.js';
import { KEYMAP } from './input.js';
import { sfx } from './audio.js';

/* ---------- Menü: fester Ablauf Hauptmenü → Modus → Einrichtung → Charakter → Kart → Strecke → Übersicht → Start ---------- */
export function modText(ch) {
  const up = [], dn = [];
  for (const k in ch.mods) { if (ch.mods[k] > 1.03) up.push(MOD_NAMES[k]); else if (ch.mods[k] < 0.97) dn.push(MOD_NAMES[k]); }
  return (up.length ? 'Plus: ' + up.join(', ') : '') + (up.length && dn.length ? ' · ' : '') + (dn.length ? 'Minus: ' + dn.join(', ') : '');
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LOCK = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const ICONS = {
  mp: '<svg viewBox="0 0 48 48"><circle cx="17" cy="17" r="7"/><circle cx="33" cy="19" r="6"/><path d="M5 40c0-8 5-13 12-13s12 5 12 13M29 30c6-2 14 1 14 10"/></svg>',
  local: '<svg viewBox="0 0 48 48"><rect x="6" y="14" width="36" height="22" rx="8"/><path d="M16 20v10M11 25h10"/><circle cx="31" cy="22" r="2.2"/><circle cx="36" cy="28" r="2.2"/></svg>',
  trial: '<svg viewBox="0 0 48 48"><circle cx="24" cy="27" r="14"/><path d="M24 27V18M20 7h8M24 7v6M37 14l3-3"/></svg>',
  boss: '<svg viewBox="0 0 48 48"><path d="M8 15l5-8 7 8 4-6 4 6 7-8 5 8-3 22H11z"/><circle cx="18" cy="25" r="2"/><circle cx="30" cy="25" r="2"/></svg>',
  settings: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="7"/><path d="M24 5v7M24 36v7M5 24h7M36 24h7M10.5 10.5l5 5M32.5 32.5l5 5M10.5 37.5l5-5M32.5 15.5l5-5"/></svg>'
};
const MODES = [
  { id: 'mp', name: 'Mehrspieler', sub: 'Online mit Freunden' },
  { id: 'local', name: 'Lokales Spiel', sub: 'Gegen Bots und/oder mit Freunden am selben Gerät' },
  { id: 'trial', name: 'Zeitrennen', sub: 'Allein gegen die Uhr, ohne Gegner' },
  { id: 'boss', name: 'Boss-Rennen', sub: 'Drei riesige Gegner · lokal oder online' },
  { id: 'settings', name: 'Einstellungen', sub: 'Ton, Name und Fortschritt' }
];

/* ----- Zustand ----- */
const ACC = { name: '', pw: '' };
const M = { i: 0, sel: 'local', settings: false, msg: '', confirm: false, fc: null, dir: '' };
const PREF = 'kj-prefs-v1';
S.hp[0] = { ch: 0, sk: 0, kt: 0, pk: 0, cs: 0 }; S.hp[1] = { ch: 1, sk: 0, kt: 0, pk: 0, cs: 0 }; S.hp[2] = { ch: 0, sk: 0, kt: 0, pk: 0, cs: 0 }; S.hp[3] = { ch: 1, sk: 0, kt: 0, pk: 0, cs: 0 };
function syncP1() { const h = S.hp[0]; S.selChar = h.ch; S.selSkin = h.sk; S.selKart = h.kt; S.selPaint = h.pk; S.selCos = h.cs | 0; }
function savePrefs() { try { localStorage.setItem(PREF, JSON.stringify({ hp: S.hp, cfg: S.cfg, mode: S.mode, track: S.selTrack, sel: M.sel, bossOnline: !!S.bossOnline })); } catch (e) {} }
function sanitize() {
  const keep = pslot;
  S.hp.forEach((h, i) => {
    useSlot(i);
    h.ch = clamp(h.ch | 0, 0, CHARS.length - 1); h.kt = clamp(h.kt | 0, 0, KARTS.length - 1);
    if (!charOk(h.ch)) { h.ch = 0; h.sk = 0; } if (!skinOk(h.ch, h.sk)) h.sk = 0;
    if (!kartOk(h.kt)) { h.kt = 0; h.pk = 0; } if (!paintOk(h.kt, h.pk)) h.pk = 0;
    h.cs = clamp(h.cs | 0, 0, COSMETICS.length); if (!cosOk(h.cs)) h.cs = 0;
  });
  useSlot(keep);
  S.cfg.humans = clamp(S.cfg.humans | 0, 1, 4); S.cfg.diff = clamp(S.cfg.diff | 0, 0, 2); S.cfg.mpMax = clamp(S.cfg.mpMax | 0, 2, 8);
  S.cfg.bots = clamp(S.cfg.bots | 0, S.cfg.humans === 1 ? 1 : 0, 8 - S.cfg.humans);
  syncP1();
}
(function loadPrefs() {
  try {
    const o = JSON.parse(localStorage.getItem(PREF) || 'null');
    if (o) {
      if (Array.isArray(o.hp)) o.hp.slice(0, 4).forEach((h, i) => Object.assign(S.hp[i], { ch: h.ch | 0, sk: h.sk | 0, kt: h.kt | 0, pk: h.pk | 0, cs: h.cs | 0 }));
      if (o.cfg) Object.assign(S.cfg, o.cfg);
      if (['mp', 'local', 'trial', 'boss'].includes(o.mode)) S.mode = o.mode;
      S.bossOnline = !!o.bossOnline;
      if (o.sel && MODES.some(m => m.id === o.sel)) M.sel = o.sel;
      if (Number.isInteger(o.track) && TRACKS[o.track]) S.selTrack = o.track;
    }
  } catch (e) {}
  sanitize();
})();

/* ----- Ablauf ----- */
function flow() {
  const f = [{ id: 'main' }];
  if (S.mode === 'boss') f.push({ id: 'boss' });
  const online = S.mode === 'mp' || (S.mode === 'boss' && S.bossOnline), local = S.mode === 'local' || (S.mode === 'boss' && !S.bossOnline);
  if (online) f.push({ id: 'mp' }); else if (local) f.push({ id: 'local' });
  const n = local ? S.cfg.humans : 1;
  for (let i = 0; i < n; i++) f.push({ id: 'char', pi: i }, { id: 'kart', pi: i });
  if (!(online && mp.on && !mpIsHost())) f.push({ id: 'track' });
  f.push({ id: 'sum' });
  return f;
}
const cur = () => M.settings ? { id: 'settings' } : flow()[Math.min(M.i, flow().length - 1)];
const lastIdx = () => flow().length - 1;

function canNext() {
  const c = cur();
  if (c.id === 'settings') return false;
  if (c.id === 'mp') return mp.on;
  if (c.id === 'sum' && (S.mode === 'mp' || (S.mode === 'boss' && S.bossOnline))) return mp.on && mpIsHost() && mpPeers().length >= 2;
  return true;
}
function go(dir) {
  const f = flow(), c = cur();
  M.dir = dir > 0 ? 'fwd' : 'back'; M.confirm = false; M.msg = '';
  if (dir > 0) {
    if (!canNext()) return;
    if (c.id === 'main') {
      if (M.sel === 'settings') { M.settings = true; }
      else { S.mode = M.sel; M.i = 1; }
    } else if (c.id === 'sum') { launch(); return; }
    else M.i = Math.min(f.length - 1, M.i + 1);
  } else {
    if (c.id === 'settings') M.settings = false;
    else if (M.i > 0) { if (c.id === 'mp' && mp.on) mpLeave(); M.i--; }
    else return;
  }
  savePrefs(); show();
}
function launch() {
  savePrefs();
  if (S.mode === 'mp' || (S.mode === 'boss' && S.bossOnline)) { mpHostGo(); return; }
  startRace();
}
export function jumpTo(id, pi) {
  const f = flow(), k = f.findIndex(s => s.id === id && (pi === undefined || s.pi === pi));
  if (k < 0) return; M.i = k; M.dir = 'back'; show();
}

/* ----- Seiten ----- */
const seg = (k, vals, curV, labels) => '<div class="seg" role="group">' + vals.map((v, i) => '<button type="button" data-a="cfg" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + (v === curV) + '">' + (labels ? labels[i] : v) + '</button>').join('') + '</div>';
const short = id => { const r = ruleOf(id); return r ? levelName(r.level) : ''; };
const stageEl = (extra) => '<div class="stage live' + (extra ? ' ' + extra : '') + '" id="stage"></div>';

function lobbyHtml() {
  const ps = mpPeers(), mx = mpMax();
  const rows = ps.map((p, i) => {
    const r = p.presence, ch = CHARS[r.ch | 0] || CHARS[0], kt = KARTS[r.kt | 0] || KARTS[0], out = i >= mx;
    return '<li class="' + (out ? 'out' : '') + '"><span class="lb">' + (i === 0 ? '★' : i + 1) + '</span><b>' + esc(String(r.n).slice(0, 12)) + (p.isMe && p.sameTab ? ' (du)' : '') + '</b><small>' + ch.name + ' · ' + kt.name + (out ? ' · Raum voll' : '') + '</small></li>';
  }).join('');
  return '<div class="lobby"><div class="lobbyHead"><span>Raum-Code</span><b class="code">' + esc(mp.code) + '</b></div>' +
    '<p class="hint">Schick den Code an deine Freunde. Sie öffnen dasselbe Spiel und treten mit dem Code bei. <b>' + Math.min(ps.length, mx) + ' / ' + mx + '</b> Plätze belegt (★ = Gastgeber).</p><ul class="plist">' + rows + '</ul></div>';
}

/* Konto-Karte direkt auf der Startseite: Anmelden oder Konto erstellen, ohne Umweg über die Einstellungen */
function accCard() {
  if (!cloudOn) return '';
  const msg = acct.busy ? 'Einen Moment …' : acct.msg, bad = /gesperrt|vergeben|stimmt|Fehler|nicht|braucht|Name:/.test(msg);
  if (acct.user) {
    return '<div class="acc in"><span class="accn">Angemeldet als <b>' + esc(acct.user) + '</b><small>' + (acct.banned ? 'Konto gesperrt, Speichern nicht möglich' : acct.sync === 'dirty' ? 'speichert …' : acct.sync === 'error' ? 'Speichern fehlgeschlagen' : 'Fortschritt ist online gesichert') + '</small></span><span class="accb">' + (acct.admin ? '<button type="button" class="ghost" data-a="admin">Admin</button>' : '') + '<button type="button" class="ghost" data-a="logout">Abmelden</button></span></div>';
  }
  return '<div class="acc"><h3>Konto (optional)</h3><p class="hint">Speichere deinen Fortschritt online und spiele überall weiter. Nur Name und Passwort, keine E-Mail.</p>' +
    '<div class="accf"><input class="txt plain" id="accName" data-in="accName" maxlength="16" placeholder="Name" aria-label="Kontoname" autocomplete="username" autocapitalize="none" spellcheck="false" value="' + esc(ACC.name) + '"><input class="txt plain" id="accPw" type="password" data-in="accPw" placeholder="Passwort" aria-label="Passwort" autocomplete="current-password" value="' + esc(ACC.pw) + '"></div>' +
    '<div class="row"><button type="button" class="cta" data-a="login"' + (acct.busy ? ' disabled' : '') + '>Anmelden</button><button type="button" class="ghost" data-a="register"' + (acct.busy ? ' disabled' : '') + '>Konto erstellen</button></div>' +
    (msg ? '<p class="hint' + (bad ? ' err' : '') + '">' + esc(msg) + '</p>' : '') + '<p class="hint">Ohne Konto spielst du einfach wie bisher.</p></div>';
}
function pageMain() {
  return '<section class="page solo"><div class="stage" aria-hidden="true"></div><div class="panel">' +
    '<p class="lead">Drei Runden in einem Themenpark im Himmel. Weiche Kühen, Pfützen und Enten aus, sammle Item-Würfel und spring mit dem Fallschirm über die Abgründe.</p>' +
    accCard() + '<div class="modes">' + MODES.map(m => '<button type="button" class="mode" data-a="mode" data-m="' + m.id + '" aria-pressed="' + (M.sel === m.id) + '">' + ICONS[m.id] + '<span><b>' + m.name + '</b><small>' + m.sub + '</small></span></button>').join('') + '</div>' +
    (news.active ? '<p class="news">' + esc(news.text) + '</p>' : '') + rankCardHtml(profiles[0], S.cfg.humans > 1 && S.mode === 'local' ? 'Rang Spieler 1' : 'Dein Rang') + rewardListHtml() + '</div></section>';
}
function pageLocal() {
  const c = S.cfg, maxBots = 8 - c.humans, minBots = c.humans === 1 ? 1 : 0;
  let keys = '';
  if (c.humans > 1) keys = '<div class="keys"><h3>Tastenbelegung (geteilter Bildschirm)</h3>' + Array.from({ length: c.humans }, (_, i) => '<p><b>Spieler ' + (i + 1) + '</b> ' + KEYMAP[i].hint + '</p>').join('') + '</div>';
  return '<section class="page solo"><div class="stage" aria-hidden="true"></div><div class="panel">' +
    '<h2 class="ptitle">Lokales Spiel</h2>' +
    '<div class="fld"><label>Menschliche Spieler</label>' + seg('humans', [1, 2, 3, 4], c.humans) + '<p class="hint">' + (c.humans === 1 ? 'Du fährst allein, gesteuert per Touch oder Tastatur.' : 'Geteilter Bildschirm. Jeder wählt später Charakter und Kart und sammelt XP in seinem eigenen Profil (Spieler 1 bis 4).') + '</p></div>' + keys +
    '<div class="fld"><label>Bots</label><div class="step"><button type="button" class="ghost" data-a="bots" data-d="-1" ' + (c.bots <= minBots ? 'disabled' : '') + ' aria-label="Weniger Bots">−</button><b id="botN">' + c.bots + '</b><button type="button" class="ghost" data-a="bots" data-d="1" ' + (c.bots >= maxBots ? 'disabled' : '') + ' aria-label="Mehr Bots">+</button></div><p class="hint">Insgesamt ' + (c.humans + c.bots) + ' Fahrer am Start (höchstens 8).</p></div>' +
    '<div class="fld"><label>Schwierigkeit der Bots</label>' + seg('diff', [0, 1, 2], c.diff, DIFF_NAMES) + '<p class="hint">' + ['Entspannt fahren, wenig Bonus-Punkte.', 'Ausgewogen, ein paar Bonus-Punkte.', 'Harte Gegner, die meisten Bonus-Punkte.'][c.diff] + '</p></div>' +
    '</div></section>';
}
function pageBoss() {
  return '<section class="page solo"><div class="stage" aria-hidden="true"></div><div class="panel"><h2 class="ptitle">Boss-Rennen</h2><p class="lead">Besiege die Riesen-Kuh, den Gummibär oder die Riesen-Ente auf ihrer Strecke. Sammle Boss-Items und nutze Nitro und Tricks in der Schwächephase.</p><div class="fld"><label>Mitspieler</label><div class="seg"><button type="button" data-a="bossOnline" data-v="0" aria-pressed="' + !S.bossOnline + '">Lokal</button><button type="button" data-a="bossOnline" data-v="1" aria-pressed="' + !!S.bossOnline + '">Online</button></div></div></div></section>';
}
function pageMp() {
  let body;
  if (!mp.on) {
    body = '<div class="fld"><label for="mpName">Dein Name</label><input id="mpName" class="txt plain" data-in="name" maxlength="12" value="' + esc(S.name) + '" autocomplete="off"></div>' +
      '<div class="box"><h3>Raum erstellen</h3><label>Spieleranzahl (mit dir)</label>' + seg('mpMax', [2, 3, 4, 5, 6, 7, 8], S.cfg.mpMax) + '<button type="button" class="cta" data-a="mpCreate">Raum erstellen</button></div>' +
      '<div class="box"><h3>Raum beitreten</h3><div class="row"><input class="txt" id="mpCode" data-in="code" maxlength="6" placeholder="Raum-Code" aria-label="Raum-Code" autocapitalize="characters" autocomplete="off"><button type="button" class="ghost" data-a="mpJoin">Beitreten</button></div></div>' +
      '<p class="hint err" id="mpMsg">' + esc(M.msg) + '</p>';
  } else {
    body = lobbyHtml() + '<button type="button" class="ghost" data-a="mpLeave">Raum verlassen</button><p class="hint">Weiter geht es mit Charakter und Kart, sobald du bereit bist. Gestartet wird auf der letzten Seite.</p>';
  }
  return '<section class="page solo"><div class="stage" aria-hidden="true"></div><div class="panel"><h2 class="ptitle">Mehrspieler</h2>' + body + '</div></section>';
}
const who = pi => S.mode === 'local' && S.cfg.humans > 1 ? 'Spieler ' + (pi + 1) + ' · ' : '';

function charTile(i, h) {
  const ok = charOk(i), id = 'char:' + CHARS[i].id, f = M.fc.ch === i;
  return '<button type="button" class="tile' + (ok ? '' : ' locked') + (f ? ' focus' : '') + '" data-a="char" data-i="' + i + '" aria-pressed="' + (h.ch === i) + '"><img alt="" src="' + thumb({ pv: 'char', ch: i, sk: 0 }) + '"><b>' + CHARS[i].name + '</b>' + (ok ? '' : LOCK + '<small>' + short(id) + '</small>') + '</button>';
}
function pageChar(pi) {
  const h = S.hp[pi], ci = M.fc.ch, c0 = CHARS[ci], chOk = charOk(ci);
  const skins = CHAR_SKINS[c0.id].map((k, i) => {
    const ok = chOk && skinOk(ci, i), id = 'skin:' + c0.id + ':' + i;
    return '<button type="button" class="tile sm' + (ok ? '' : ' locked') + (M.fc.sk === i ? ' focus' : '') + '" data-a="skin" data-i="' + i + '" aria-pressed="' + (h.ch === ci && h.sk === i) + '"><img alt="" src="' + thumb({ pv: 'char', ch: ci, sk: i }) + '"><b>' + k[0] + '</b>' + (ok ? '' : LOCK + '<small>' + (chOk ? short(id) : 'Charakter') + '</small>') + '</button>';
  }).join('');
  let lockMsg = '';
  if (!chOk) lockMsg = 'Gesperrt: ' + unlockHint('char:' + c0.id);
  else if (!skinOk(ci, M.fc.sk)) lockMsg = 'Gesperrt: ' + unlockHint('skin:' + c0.id + ':' + M.fc.sk);
  return '<section class="page">' + stageEl() + '<div class="panel"><h2 class="ptitle">' + who(pi) + 'Charakter</h2>' +
    '<div class="grid5">' + CHARS.map((c, i) => charTile(i, h)).join('') + '</div>' +
    '<p class="info"><b>' + c0.name + '</b> der ' + c0.kind + '. ' + c0.note + ' ' + modText(c0) + '</p>' +
    '<h3 class="sec">Skin</h3><div class="grid3">' + skins + '</div>' +
    '<p class="lockmsg" id="lockMsg"' + (lockMsg ? '' : ' hidden') + '>' + LOCK + '<span>' + esc(lockMsg) + '</span></p></div></section>';
}
function pageKart(pi) {
  const h = S.hp[pi], ki = M.fc.kt, d0 = KARTS[ki], kOk = kartOk(ki);
  const cards = KARTS.map((d, i) => {
    const ok = kartOk(i), rows = [['Tempo', d.max / 160], ['Antritt', d.acc / 76], ['Lenkung', d.turn / 2.4]];
    return '<button type="button" class="card' + (ok ? '' : ' locked') + (ki === i ? ' focus' : '') + '" style="--c:' + d.css + '" data-a="kart" data-i="' + i + '" aria-pressed="' + (h.kt === i) + '"><img alt="" src="' + thumb({ pv: 'kart', kt: i, pk: 0, drv: CHARS[h.ch].id === 'anna' && i === 0 ? { ch: h.ch, sk: h.sk } : undefined }) + '"><span class="ct"><h3>' + d.name + '<small>' + d.role + '</small></h3><span class="stats">' +
      rows.map(r => '<span class="stat">' + r[0] + '<span class="bar"><i style="width:' + Math.round(clamp(r[1], 0.1, 1) * 100) + '%"></i></span></span>').join('') + '</span></span>' + (ok ? '' : LOCK + '<small class="lt">' + short('kart:' + d.id) + '</small>') + '</button>';
  }).join('');
  const paints = KART_SKINS[d0.id].map((k, i) => {
    const ok = kOk && paintOk(ki, i), id = 'paint:' + d0.id + ':' + i;
    const name = CHARS[h.ch].id === 'anna' && d0.id === 'blitz' && i === 0 ? 'Anna-Edition' : k[0];
    return '<button type="button" class="tile sm' + (ok ? '' : ' locked') + (M.fc.pk === i ? ' focus' : '') + '" data-a="paint" data-i="' + i + '" aria-pressed="' + (h.kt === ki && h.pk === i) + '"><img alt="" src="' + thumb({ pv: 'kart', kt: ki, pk: i, drv: name === 'Anna-Edition' ? { ch: h.ch, sk: h.sk } : undefined }) + '"><b>' + name + '</b>' + (ok ? '' : LOCK + '<small>' + (kOk ? short(id) : 'Kart') + '</small>') + '</button>';
  }).join('');
  const coss = [['Kein Schmuck', 0]].concat(COSMETICS.map((c, i) => [c.name, i + 1])).map(([nm, k]) => {
    const ok = cosOk(k);
    return '<button type="button" class="tile sm tcos' + (ok ? '' : ' locked') + (M.fc.cs === k ? ' focus' : '') + '" data-a="cos" data-i="' + k + '" aria-pressed="' + (h.cs === k) + '"><b>' + nm + '</b>' + (ok ? '' : LOCK + '<small>' + short('cos:' + COSMETICS[k - 1].id) + '</small>') + '</button>';
  }).join('');
  let lockMsg = '';
  if (!cosOk(M.fc.cs)) lockMsg = 'Gesperrt: ' + unlockHint('cos:' + COSMETICS[M.fc.cs - 1].id);
  else if (!kOk) lockMsg = 'Gesperrt: ' + unlockHint('kart:' + d0.id);
  else if (!paintOk(ki, M.fc.pk)) lockMsg = 'Gesperrt: ' + unlockHint('paint:' + d0.id + ':' + M.fc.pk);
  return '<section class="page">' + stageEl() + '<div class="panel"><h2 class="ptitle">' + who(pi) + 'Kart</h2>' +
    '<div class="cards">' + cards + '</div><h3 class="sec">Lack</h3><div class="grid3">' + paints + '</div><h3 class="sec">Seltener Kartschmuck</h3><div class="grid4">' + coss + '</div>' +
    '<p class="lockmsg" id="lockMsg"' + (lockMsg ? '' : ' hidden') + '>' + LOCK + '<span>' + esc(lockMsg) + '</span></p></div></section>';
}
function pageTrack() {
  return '<section class="page"><div class="stage" aria-hidden="true"></div><div class="panel"><h2 class="ptitle">Strecke</h2><div class="tracks">' + TRACKS.map((t, i) => {
    const bt = lsGet('kurvenjaeger-best-' + t.id), tt = lsGet('kurvenjaeger-tt-' + t.id), tags = [t.gaps + ' Abgründe'].concat(t.loop ? ['Looping'] : []);
    return '<button type="button" class="trk" data-a="track" data-i="' + i + '" aria-pressed="' + (i === S.selTrack) + '"><canvas width="300" height="170" data-t="' + i + '"></canvas><span class="tt"><b>' + t.name + '</b><small>' + t.info + '</small><span class="tags">' + tags.map(g => '<i>' + g + '</i>').join('') + '</span><small>' + (bt ? 'Bestzeit Rennen: ' + fmt(bt) : 'Noch keine Rennzeit') + (tt ? ' · Zeitrennen: ' + fmt(tt) : '') + '</small></span></button>';
  }).join('') + '</div></div></section>';
}
function pageSum() {
  const ps = mpPeers(), host = ps[0], online = S.mode === 'mp' || (S.mode === 'boss' && S.bossOnline), local = S.mode === 'local' || (S.mode === 'boss' && !S.bossOnline), tIdx = online && mp.on && host && !mpIsHost() ? clamp(host.presence.tr | 0, 0, TRACKS.length - 1) : S.selTrack, t = TRACKS[tIdx];
  const n = local ? S.cfg.humans : 1;
  let rows = '';
  for (let i = 0; i < n; i++) {
    const h = S.hp[i], c = CHARS[h.ch], k = KARTS[h.kt];
    const paintName = c.id === 'anna' && k.id === 'blitz' && h.pk === 0 ? 'Anna-Edition' : KART_SKINS[k.id][h.pk][0];
    rows += '<div class="srow"><div class="si"><img alt="" src="' + thumb({ pv: 'char', ch: h.ch, sk: h.sk }) + '"><img alt="" src="' + thumb({ pv: 'kart', kt: h.kt, pk: h.pk, drv: paintName === 'Anna-Edition' ? { ch: h.ch, sk: h.sk } : undefined }) + '"></div><div class="st"><small>' + (n > 1 ? 'Spieler ' + (i + 1) : 'Dein Fahrer') + '</small><b>' + c.name + ' · ' + k.name + '</b><span>Skin ' + CHAR_SKINS[c.id][h.sk][0] + ' · Lack ' + paintName + '</span></div><button type="button" class="lnk" data-a="goto" data-s="char" data-p="' + i + '">Ändern</button></div>';
  }
  const mode = S.mode === 'boss' ? 'Boss-Rennen' : S.mode === 'mp' ? 'Mehrspieler' : S.mode === 'trial' ? 'Zeitrennen' : 'Lokales Spiel';
  let opp;
  if (local) opp = '<div class="srow"><div class="st"><small>Gegner</small><b>' + (S.mode === 'boss' ? ['Riesen-Kuh', 'Gummibär', 'Riesen-Ente'][tIdx] + ' · ' : '') + (S.cfg.bots ? S.cfg.bots + (S.cfg.bots === 1 ? ' Bot' : ' Bots') + ' · ' + DIFF_NAMES[S.cfg.diff] : 'Keine Bots') + '</b><span>' + (S.cfg.humans > 1 ? S.cfg.humans + ' Spieler am geteilten Bildschirm' : 'Du fährst allein gegen die Bots') + '</span></div><button type="button" class="lnk" data-a="goto" data-s="local">Ändern</button></div>';
  else if (S.mode === 'trial') opp = '<div class="srow"><div class="st"><small>Gegner</small><b>Keine</b><span>Du fährst gegen die Uhr, Item-Würfel sind aus.</span></div></div>';
  else opp = '<div class="srow col"><div class="st"><small>Raum</small><b>Raum ' + esc(mp.code) + '</b></div>' + lobbyHtml() + '</div>';
  const tr = '<div class="srow"><div class="si"><canvas width="300" height="170" data-t="' + tIdx + '"></canvas></div><div class="st"><small>Strecke</small><b>' + t.name + '</b><span>' + t.info + '</span></div>' + (online && !mpIsHost() ? '' : '<button type="button" class="lnk" data-a="goto" data-s="track">Ändern</button>') + '</div>';
  let foot = '';
  if (online) foot = '<p class="hint">' + (!mp.on ? 'Du bist in keinem Raum.' : ps.length < 2 ? 'Warte auf Mitspieler …' : mpIsHost() ? 'Alle da? Dann starte das Rennen für alle.' : 'Der Gastgeber (★) startet das Rennen. Die Strecke bestimmt er.') + '</p>';
  return '<section class="page">' + stageEl('track') + '<div class="panel"><h2 class="ptitle">Rennübersicht</h2><div class="srow"><div class="st"><small>Modus</small><b>' + mode + '</b></div><button type="button" class="lnk" data-a="goto" data-s="main">Ändern</button></div>' + rows + opp + tr + foot + '</div></section>';
}
function accountHtml() {
  if (!cloudOn) return '';
  let h = '<div class="fld"><label>Konto (optional)</label>';
  if (acct.user) {
    h += '<p class="info">Angemeldet als <b>' + esc(acct.user) + '</b>' + (acct.banned ? ' · Konto gesperrt, Speichern nicht möglich' : acct.sync === 'dirty' ? ' · speichert …' : acct.sync === 'error' ? ' · Speichern fehlgeschlagen' : ' · Fortschritt ist online gesichert') + '. Du kannst auf jedem Gerät mit Name und Passwort weiterspielen.</p>' +
      '<div class="row"><button type="button" class="ghost" data-a="logout">Abmelden</button>' + (acct.admin ? '<button type="button" class="cta" data-a="admin">Admin-Bereich</button>' : '') + '</div>';
  } else {
    h += '<p class="hint">Mit einem Konto wird dein Fortschritt online gespeichert und ist überall da. Du brauchst nur einen Namen und ein Passwort, keine E-Mail. Ohne Konto spielst du wie bisher lokal.</p>' +
      '<input class="txt plain" id="accName" data-in="accName" maxlength="16" placeholder="Name (3 bis 16 Zeichen)" aria-label="Kontoname" autocomplete="username" autocapitalize="none" spellcheck="false" value="' + esc(ACC.name) + '">' +
      '<input class="txt plain" id="accPw" type="password" data-in="accPw" placeholder="Passwort (mind. 6 Zeichen)" aria-label="Passwort" autocomplete="current-password" value="' + esc(ACC.pw) + '">' +
      '<div class="row"><button type="button" class="cta" data-a="login"' + (acct.busy ? ' disabled' : '') + '>Anmelden</button><button type="button" class="ghost" data-a="register"' + (acct.busy ? ' disabled' : '') + '>Konto erstellen</button></div>';
  }
  return h + '<p class="hint' + (/gesperrt|vergeben|stimmt|Fehler|nicht|braucht|Name:/.test(acct.msg) ? ' err' : '') + '">' + esc(acct.busy ? 'Einen Moment …' : acct.msg) + '</p></div>';
}
function pageSettings() {
  return '<section class="page solo"><div class="stage" aria-hidden="true"></div><div class="panel"><h2 class="ptitle">Einstellungen</h2>' +
    '<div class="fld"><label>Ton</label><div class="seg"><button type="button" data-a="mute" data-v="0" aria-pressed="' + !sfx.muted() + '">Ton an</button><button type="button" data-a="mute" data-v="1" aria-pressed="' + sfx.muted() + '">Ton aus</button></div></div>' +
    '<div class="fld"><label>Effekte (Tempo-Linien, Wackeln, Vignette)</label><div class="seg"><button type="button" data-a="fx" data-v="1" aria-pressed="' + (S.fx !== 0) + '">Normal</button><button type="button" data-a="fx" data-v="0" aria-pressed="' + (S.fx === 0) + '">Aus</button></div></div>' +
    '<div class="fld"><label for="setName">Spielername (für Mehrspieler)</label><input id="setName" class="txt plain" data-in="name" maxlength="12" value="' + esc(S.name) + '" autocomplete="off"></div>' +
    accountHtml() + '<div class="fld"><label>Fortschritt</label>' + profiles.slice(0, Math.max(1, S.mode === 'local' ? S.cfg.humans : 1)).map((p, i) => rankCardHtml(p, S.cfg.humans > 1 && S.mode === 'local' ? 'Spieler ' + (i + 1) : 'Dein Rang') + '<p class="info">' + p.races + ' Rennen · ' + p.wins + ' Siege · ' + p.drifts + ' Drift-Boosts · ' + p.jumps + ' Sprünge</p>').join('') +
    '<button type="button" class="ghost danger" data-a="reset">' + (M.confirm ? 'Wirklich alles löschen? Nochmal tippen' : 'Fortschritt zurücksetzen') + '</button></div></div></section>';
}

/* ----- Streckenvorschau (aus der Streckenform gezeichnet) ----- */
function drawTrack(cv, def) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, def.sky[0]); gr.addColorStop(1, def.sky[1]); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const pts = []; let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
  for (let i = 0; i < 240; i++) { const t = i / 240 * Math.PI * 2, r = def.f(t); const x = Math.cos(t) * r, z = Math.sin(t) * r; pts.push([x, z]); minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
  const sc = Math.min((W - 60) / (maxx - minx), (H - 44) / (maxz - minz)), ox = (W - (maxx - minx) * sc) / 2 - minx * sc, oy = (H - (maxz - minz) * sc) / 2 - minz * sc;
  const P = pts.map(p => [ox + p[0] * sc, oy + p[1] * sc]);
  const path = () => { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
  g.lineJoin = 'round'; g.lineCap = 'round';
  path(); g.lineWidth = 56; g.strokeStyle = def.top; g.stroke(); g.fillStyle = def.top; g.fill();
  g.save(); g.translate(0, 7); path(); g.lineWidth = 56; g.strokeStyle = def.cliff[0]; g.globalCompositeOperation = 'destination-over'; g.stroke(); g.restore();
  g.globalCompositeOperation = 'source-over';
  path(); g.lineWidth = 26; g.strokeStyle = hx(def.curb[0]); g.stroke();
  path(); g.lineWidth = 20; g.strokeStyle = '#2b3040'; g.stroke();
  path(); g.lineWidth = 2.5; g.setLineDash([9, 9]); g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke(); g.setLineDash([]);
  const a = P[0], b = P[3];
  g.save(); g.translate(a[0], a[1]); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2); g.fillStyle = '#fff'; g.fillRect(-11, -2, 22, 4); g.fillStyle = '#111'; g.fillRect(-11, -2, 5.5, 2); g.fillRect(0, -2, 5.5, 2); g.restore();
}
function drawTrackCanvases() { document.querySelectorAll('#page canvas[data-t]').forEach(cv => drawTrack(cv, TRACKS[+cv.dataset.t])); }

/* ----- Anzeige ----- */
function backdrop() { buildWorld(TRACKS[S.selTrack]); resetRace(); }
const KICK = { main: 'Hauptmenü', boss: 'Boss-Rennen', mp: 'Mehrspieler', local: 'Lokales Spiel', char: 'Charakterauswahl', kart: 'Autoauswahl', track: 'Streckenauswahl', sum: 'Rennübersicht', settings: 'Einstellungen' };
function focusFor(c) {
  const h = S.hp[c.pi | 0];
  M.fc = { ch: h.ch, sk: h.sk, kt: h.kt, pk: h.pk, cs: h.cs | 0 };
}
function updatePreview() {
  const c = cur(), el = $('#stage.live');
  if (!el || (c.id !== 'char' && c.id !== 'kart')) { clearPreview(); return; }
  const h = S.hp[c.pi | 0];
  setStage(el);
  if (c.id === 'char') setPreview({ pv: 'char', ch: M.fc.ch, sk: M.fc.sk });
  else setPreview({ pv: 'kart', kt: M.fc.kt, pk: M.fc.pk, cs: M.fc.cs, drv: { ch: h.ch, sk: h.sk } });
}
function setNav() {
  const f = flow(), c = cur(), back = $('#navBack'), next = $('#navNext');
  back.disabled = !M.settings && M.i === 0; back.hidden = false;
  let label = 'Weiter';
  if (c.id === 'sum') label = (S.mode === 'mp' || (S.mode === 'boss' && S.bossOnline)) ? (mpIsHost() ? 'Gemeinsam starten' : 'Warte auf Gastgeber') : 'Rennen starten';
  next.textContent = label; next.disabled = !canNext(); next.hidden = c.id === 'settings';
  $('#navStep').textContent = c.id === 'settings' ? '' : 'Schritt ' + (Math.min(M.i, f.length - 1) + 1) + ' von ' + f.length;
}
export function show(anim) {
  const c = cur(), pg = $('#page'), top = $('.mscroll');
  useSlot(c.id === 'char' || c.id === 'kart' ? c.pi | 0 : 0);
  if (c.id === 'char' || c.id === 'kart') { if (!M.fc || M.fcFor !== c.id + (c.pi | 0)) { focusFor(c); M.fcFor = c.id + (c.pi | 0); } } else M.fcFor = '';
  if (c.id === 'char' || c.id === 'kart') sanitize();
  if (c.id === 'main' || c.id === 'track' || c.id === 'sum') { if (anim !== false) backdrop(); }
  const html = { main: pageMain, boss: pageBoss, mp: pageMp, local: pageLocal, char: () => pageChar(c.pi), kart: () => pageKart(c.pi), track: pageTrack, sum: pageSum, settings: pageSettings }[c.id]();
  const keep = anim === false ? top.scrollTop : 0;
  pg.innerHTML = html;
  if (anim !== false) { pg.className = ''; void pg.offsetWidth; pg.className = 'in-' + (M.dir || 'fwd'); }
  top.scrollTop = keep;
  $('#mKicker').textContent = KICK[c.id];
  if (c.id === 'track' || c.id === 'sum') drawTrackCanvases();
  updatePreview(); setNav();
  mpLobbyPresence();
}
export function renderMenu(reset) {
  if (reset) { M.settings = false; M.dir = 'back'; M.i = S.mode === 'mp' && mp.on ? lastIdx() : 0; }
  show();
}

/* ----- Klicks ----- */
function act(a, d) {
  const c = cur(); useSlot(c.id === 'char' || c.id === 'kart' ? c.pi | 0 : 0);
  if (a === 'mode') { if (M.sel === d.m) { go(1); return; } M.sel = d.m; document.querySelectorAll('.mode').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === d.m)); savePrefs(); return; }
  if (a === 'bossOnline') { S.bossOnline = d.v === '1'; savePrefs(); show(false); return; }
  if (a === 'cfg') {
    const v = +d.v;
    if (d.k === 'humans') { S.cfg.humans = v; sanitize(); show(false); }
    else if (d.k === 'diff') { S.cfg.diff = v; show(false); }
    else if (d.k === 'mpMax') { S.cfg.mpMax = v; document.querySelectorAll('[data-k="mpMax"]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === v)); }
    savePrefs(); return;
  }
  if (a === 'bots') { S.cfg.bots += +d.d; sanitize(); show(false); savePrefs(); return; }
  if (a === 'char') {
    const i = +d.i, h = S.hp[c.pi | 0]; M.fc.ch = i; M.fc.sk = h.ch === i ? h.sk : 0;
    if (charOk(i)) { if (h.ch !== i) { h.ch = i; h.sk = 0; } M.fc.sk = h.sk; syncP1(); }
    show(false); return;
  }
  if (a === 'skin') {
    const i = +d.i, h = S.hp[c.pi | 0]; M.fc.sk = i;
    if (charOk(M.fc.ch) && skinOk(M.fc.ch, i)) { h.ch = M.fc.ch; h.sk = i; syncP1(); }
    show(false); return;
  }
  if (a === 'kart') {
    const i = +d.i, h = S.hp[c.pi | 0]; M.fc.kt = i; M.fc.pk = h.kt === i ? h.pk : 0;
    if (kartOk(i)) { if (h.kt !== i) { h.kt = i; h.pk = 0; } M.fc.pk = h.pk; syncP1(); }
    show(false); return;
  }
  if (a === 'paint') {
    const i = +d.i, h = S.hp[c.pi | 0]; M.fc.pk = i;
    if (kartOk(M.fc.kt) && paintOk(M.fc.kt, i)) { h.kt = M.fc.kt; h.pk = i; syncP1(); }
    show(false); return;
  }
  if (a === 'cos') {
    const k = +d.i, h = S.hp[c.pi | 0]; M.fc.cs = k;
    if (cosOk(k)) { h.cs = k; syncP1(); }
    show(false); return;
  }
  if (a === 'track') {
    const i = +d.i; if (i !== S.selTrack) { S.selTrack = i; buildWorld(TRACKS[i]); resetRace(); savePrefs(); }
    document.querySelectorAll('.trk').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i)); return;
  }
  if (a === 'goto') { if (d.s === 'main') { M.i = 0; M.dir = 'back'; show(); } else jumpTo(d.s, d.p === undefined ? undefined : +d.p); return; }
  if (a === 'mpCreate') { M.msg = 'Raum wird erstellt …'; show(false); mp.max = S.cfg.mpMax; mpCreate(S.cfg.mpMax).then(err => { M.msg = err; show(false); }); return; }
  if (a === 'mpJoin') { const code = ($('#mpCode').value || ''); M.msg = 'Verbinde …'; const m = $('#mpMsg'); if (m) m.textContent = M.msg; mpJoin(code).then(err => { M.msg = err; show(false); }); return; }
  if (a === 'mpLeave') { mpLeave().then(() => show(false)); return; }
  if (a === 'login') { signIn(ACC.name.trim(), ACC.pw); return; }
  if (a === 'register') { signUp(ACC.name.trim(), ACC.pw); return; }
  if (a === 'logout') { signOut().then(() => { sanitize(); show(false); }); return; }
  if (a === 'admin') { openAdmin(); return; }
  if (a === 'fx') { S.fx = d.v === '0' ? 0 : 1; try { localStorage.setItem('kj-fx', String(S.fx)); } catch (e) {} show(false); return; }
  if (a === 'mute') { sfx.init(); sfx.set(d.v !== '1'); show(false); return; }
  if (a === 'reset') { if (!M.confirm) { M.confirm = true; show(false); return; } resetSave(); M.confirm = false; sanitize(); show(false); return; }
}
$('#page').addEventListener('click', e => {
  const t = e.target.closest('[data-a]'); if (!t || t.disabled) return;
  act(t.dataset.a, t.dataset);
});
$('#page').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.in === 'name') { S.name = t.value.slice(0, 12); try { localStorage.setItem('kj-name', S.name); } catch (x) {} }
  if (t.dataset.in === 'accName') ACC.name = t.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
  if (t.dataset.in === 'accPw') ACC.pw = t.value;
  if (t.dataset.in === 'code') t.value = t.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});
$('#page').addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.dataset.in === 'code') act('mpJoin', {});
  else if (e.target.dataset.in === 'accName' || e.target.dataset.in === 'accPw') act('login', {});
});
$('#navBack').addEventListener('click', () => go(-1));
$('#navNext').addEventListener('click', () => go(1));
addEventListener('keydown', e => {
  if (S.state !== 'menu' || e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') go(-1);
});
/* Mehrspieler-Änderungen (Mitspieler kommen/gehen) aktualisieren Lobby und Start-Schaltfläche */
export function initMenu() { mp.onChange = menuMpChanged; onCloud(() => { if (S.state !== 'menu') return; sanitize(); const c = cur(); if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.in && !acct.busy) return; show(false); }); }
function menuMpChanged() {
  if (S.state !== 'menu') return;
  const c = cur();
  if (c.id === 'mp' && !mp.on && M.msg === '') return;
  if (c.id === 'mp' || c.id === 'sum') show(false); else setNav();
}
setInterval(() => { if (S.state === 'menu') mpLobbyPresence(); }, 1000);

/* Ergebnis- und Belohnungsseiten: Weitere Schaltflächen (rwBtn siehe rewards.js) */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-nav]'); if (!t) return;
  const n = t.dataset.nav;
  if (n === 'again') { if (mp.on && mp.active) { if (mpIsHost() && mpPeers().length > 1) mpHostGo(); else toMenu(); } else startRace(); }
  else if (n === 'track') toTrackSelect();
  else toMenu();
});

S.last = 0;
export function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - S.last) / 1000 || 0.016); S.last = t;
  update(dt); draw(dt); updateHud();
}
