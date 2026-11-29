export function chooseSection({ near, avoid, gap, turn }, desiredLength = 34, preferCurves = false) {
  const n = near.length;
  for (const length of [desiredLength, Math.max(16, Math.floor(desiredLength * 0.7))]) {
    let best = null, score = Infinity;
    for (let start = Math.floor(n * 0.18); start + length < Math.floor(n * 0.9); start++) {
      let cost = 0, clear = true;
      for (let i = start - 5; i < start + length + 5; i++) {
        if (near[i] || avoid[i] || gap[i]) { clear = false; break; }
        cost += turn[i] || 0;
      }
      const rank = preferCurves ? -cost : cost;
      if (clear && rank < score) { best = { start, length }; score = rank; }
    }
    if (best) return best;
  }
  return null;
}

export const sectionContains = (section, idx) => !!section && idx >= section.start && idx < section.start + section.length;

export function sectionDepth(section, idx) {
  if (!section || section.type !== 'water') return 0;
  const t = (idx - section.start) / section.length;
  if (t <= 0 || t >= 1) return 0;
  const ramp = 0.2;
  const blend = x => x * x * (3 - 2 * x);
  if (t < ramp) return -55 * blend(t / ramp);
  if (t > 1 - ramp) return -55 * blend((1 - t) / ramp);
  return -55;
}

export function sectionSurface(type) {
  if (type === 'water') return { speed: 0.82, accel: 0.8, grip: 0.54, color: 0xbfeeff };
  if (type === 'mud') return { speed: 0.68, accel: 0.65, grip: 0.72, color: 0x806144 };
  return { speed: 0.62, accel: 0.6, grip: 0.42, color: 0xff9ad2 };
}
