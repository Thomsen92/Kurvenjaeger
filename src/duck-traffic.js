/* Enten schwimmen im tiefen Teil der Wasserbahn hin und zurück. */
export function chooseDuckPatrols(section, ds) {
  if (!section || section.type !== 'water') return [];
  const first = Math.ceil(section.start + section.length * 0.22);
  const last = Math.floor(section.start + section.length * 0.78);
  const run = Math.max(16, Math.round(260 / ds));
  const patrols = [];
  for (let start = first; start + run <= last; start += run + 9) {
    const k = patrols.length, end = start + run;
    patrols.push({ start, end, idx: end - (k % 3) * run * 0.2, dir: -1,
      lane: [-42, -16, 18, 42][k % 4], speed: 32 + (k % 3) * 7 });
  }
  return patrols;
}

export function advanceDuck(duck, dt, ds) {
  let next = duck.idx + duck.dir * duck.speed * dt / ds;
  while (next < duck.start || next > duck.end) {
    if (next < duck.start) { next = duck.start + (duck.start - next); duck.dir = 1; }
    else { next = duck.end - (next - duck.end); duck.dir = -1; }
  }
  if (next === duck.start) duck.dir = 1;
  if (next === duck.end) duck.dir = -1;
  duck.idx = next;
}
