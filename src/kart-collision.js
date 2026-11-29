/* Impuls zwischen zwei Karts in der Fahrbahnebene. Gibt die Aufprallstärke zurück. */
export function resolveKartPair(a, b, min = 22) {
  let dx = b.x - a.x, dz = b.z - a.z, dist = Math.hypot(dx, dz);
  if (dist >= min) return 0;
  if (dist < 0.001) { dx = Math.cos(a.a); dz = Math.sin(a.a); dist = 1; }
  const nx = dx / dist, nz = dz / dist;
  const ia = a.remote ? 0 : 1 / Math.max(0.3, a.st.mass);
  const ib = b.remote ? 0 : 1 / Math.max(0.3, b.st.mass);
  const total = ia + ib;
  if (total === 0) return 0;
  const overlap = min - Math.hypot(b.x - a.x, b.z - a.z);
  a.x -= nx * overlap * ia / total; a.z -= nz * overlap * ia / total;
  b.x += nx * overlap * ib / total; b.z += nz * overlap * ib / total;
  const rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (rv <= 0) return 0;
  const impulse = 1.38 * rv / total;
  a.vx -= nx * impulse * ia; a.vz -= nz * impulse * ia;
  b.vx += nx * impulse * ib; b.vz += nz * impulse * ib;
  const tx = -nz, tz = nx;
  const tangent = (a.vx - b.vx) * tx + (a.vz - b.vz) * tz;
  const gripImpulse = Math.max(-impulse * 0.18, Math.min(impulse * 0.18, tangent * 0.22 / total));
  a.vx -= tx * gripImpulse * ia; a.vz -= tz * gripImpulse * ia;
  b.vx += tx * gripImpulse * ib; b.vz += tz * gripImpulse * ib;
  for (const c of [a, b]) if (!c.remote) c.s = Math.max(0, c.vx * Math.cos(c.a) + c.vz * Math.sin(c.a));
  return rv;
}
