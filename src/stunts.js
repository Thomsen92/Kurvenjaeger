import * as THREE from 'three';
import { awardNitro } from './nitro.js';

const AXES = { front: new THREE.Vector3(0, 0, 1), back: new THREE.Vector3(0, 0, -1), rollL: new THREE.Vector3(-1, 0, 0), rollR: new THREE.Vector3(1, 0, 0), spin360: new THREE.Vector3(0, 1, 0) };
const NAMES = { front: 'Vorwärtssalto', back: 'Rückwärtssalto', rollL: 'Seitenrolle links', rollR: 'Seitenrolle rechts', spin360: '360-Grad-Drehung' };
const VALUES = { front: 100, back: 120, rollL: 130, rollR: 130, spin360: 150 };

export function initStunts(c) {
  c.stuntQ = new THREE.Quaternion(); c.stuntQueue = []; c.stuntActive = null;
  c.stuntLastTap = -10; c.stuntDone = []; c.stuntPoints = 0; c.stuntBanner = '';
  c.stuntHistory = {};
}

export function queueTrick(c, time, steer = c.steer, brake = c.brake) {
  if (!c.air || c.fall || c.loop || c.chute || c.airTime < 0.25 || c.stuntQueue.length >= 3) return false;
  const id = brake ? 'back' : steer < -0.35 ? 'rollL' : steer > 0.35 ? 'rollR' : 'front';
  if (time - c.stuntLastTap < 0.27) {
    if (c.stuntQueue.length) c.stuntQueue[c.stuntQueue.length - 1] = { id: 'spin360', angle: 0 };
    else c.stuntQueue.push({ id: 'spin360', angle: 0 });
  } else c.stuntQueue.push({ id, angle: 0 });
  c.stuntLastTap = time;
  c.stuntBanner = NAMES[c.stuntQueue[c.stuntQueue.length - 1].id];
  return true;
}

export function stepStunts(c, dt) {
  if (!c.air || c.fall || c.loop) return;
  if (!c.stuntActive) c.stuntActive = c.stuntQueue.shift() || null;
  const a = c.stuntActive; if (!a) return;
  const delta = Math.min(2 * Math.PI - a.angle, dt * 11.5);
  c.stuntQ.multiply(new THREE.Quaternion().setFromAxisAngle(AXES[a.id], delta));
  a.angle += delta;
  if (a.angle >= 2 * Math.PI - 0.001) {
    c.stuntDone.push(a.id); c.stuntActive = null;
    c.stuntPoints += VALUES[a.id] * (1 + 0.3 * (c.stuntDone.length - 1));
  }
}

export function landStunts(c) {
  const aligned = new THREE.Vector3(0, 1, 0).applyQuaternion(c.stuntQ).y > 0.8;
  const clean = aligned && !c.stuntActive && c.stuntQueue.length === 0;
  const points = clean ? Math.round(c.stuntPoints * 1.5) : 0;
  if (points) {
    let reward = 0;
    for (const id of c.stuntDone) {
      reward += (c.stuntHistory[id] || 0) > 2 ? 3 : 8;
      c.stuntHistory[id] = (c.stuntHistory[id] || 0) + 1;
    }
    awardNitro(c, reward + 5, true);
  }
  c.stuntQueue = []; c.stuntActive = null; c.stuntDone = []; c.stuntPoints = 0;
  c.stuntBanner = '';
  return { clean, points, fall: !aligned };
}
