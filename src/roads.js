// Roads are lines in a warped (u,v) space, so they curve and meet at different angles
import { CFG } from './config.js';
import { watery, rural, riverDist, zone, isAirport, airport } from './city.js';
const p = CFG.WORLD_SEED % 628 / 100, R = 0.7071;
const rand = (a, b) => { const s = Math.sin(a * 91.7 + b * 47.3 + p) * 43758.5453; return s - Math.floor(s); };
export const warp = (x, z) => [x + 30 * Math.sin(z / 130 + p) + 14 * Math.sin(x / 97 + z / 211),
  z + 30 * Math.sin(x / 150 + p * 2) + 14 * Math.sin(z / 83 + x / 190)];
// the warp stretches space, so divide by its slope to get true world distances across a road
export function stretch(axis, x, z) {
  const a = Math.cos(x / 97 + z / 211), b = Math.cos(z / 83 + x / 190);
  return axis === 0 ? Math.hypot(1 + 14 / 97 * a, 30 / 130 * Math.cos(z / 130 + p) + 14 / 211 * a)
    : Math.hypot(30 / 150 * Math.cos(x / 150 + p * 2) + 14 / 190 * b, 1 + 14 / 83 * b);
}
// axis 0 runs north-south, 1 east-west, 2 is the diagonal expressway
export const GAP = [190, 210, 1800];
export function line(axis, i) {
  const pos = i * GAP[axis] + (axis < 2 ? (rand(i, axis) - 0.5) * 60 : 300);
  const width = axis === 2 || (axis === 0 && i % 9 === 0) ? 39 : 27; // one width per road for its whole length
  return { pos, width };
}
export function massif(v, u) {
  return null; // mountains and tunnels removed
  const i = Math.round(u / GAP[0] / 9) * 9, k = Math.round(v / 720), cu = line(0, i).pos, cv = k * 720;
  if (rand(i + 3, k + 11) > 0.1 || Math.abs(cv - railPos(cv, cu)) < 280 || Math.hypot(cu, cv) < 600 || Math.abs((cu + cv) * R - line(2, Math.round(((cu + cv) * R - 300) / GAP[2])).pos) < 200) return null;
  return { u: cu, v: cv, r: 170 };
}
export function exists(axis, i, t) {
  if (axis === 2) return false; // some street stretches are missing: bigger blocks
  const { width, pos } = line(axis, i);
  const u = axis === 0 ? pos : axis === 1 ? t : (pos - t) * R, v = axis === 0 ? t : axis === 1 ? pos : (pos + t) * R;
  const field = (x, z) => airport(Math.floor(x / 64), Math.floor(z / 64));
  if ([-90, 0, 90].some(a => [-90, 0, 90].some(b => field(u + a, v + b)))) {
    const [x, z] = point(axis, pos, t), h = width / 2 + 6;
    if ([-h, 0, h].some(o => field(x + (axis ? 0 : o), z + (axis ? o : 0)))) return false;
  }
  const m = massif(v, u); // only the highway goes through a mountain
  if (m && !(axis === 0 && width > 10) && Math.hypot(u - m.u, v - m.v) < m.r + 20
    && riverDist(...point(axis, pos, t)) > 3) return false;
  if (axis === 1 && Math.abs(pos - railPos(pos, 0)) < 330) return false; // nothing crosses under a flyover ramp
  return true; // no random gaps
}
export function railPos(v, u) {
  const k = Math.round((v - 360) / 960);
  return 360 + k * 960 + (rand(k, 17) - 0.5) * 160 + (60 + rand(k, 23) * 70) * Math.sin(u / (260 + rand(k, 29) * 240) + k * 2.4);
}
// flyover over a railway: long, smooth ramps; never built beside water or the diagonal
const flat = new Map();
export function lift(v, u) {
  const rv = railPos(v, u), d = Math.abs(v - rv);
  if (d >= 180) return 0;
  const key = Math.round(u) + ',' + rv;
  let no = flat.get(key);
  if (no === undefined) {
    no = Math.abs((u + rv) * R - line(2, Math.round(((u + rv) * R - 300) / GAP[2])).pos) < 260
      || [-180, -135, -90, -45, 0, 45, 90, 135, 180].some(q => !exists(0, Math.round(u / GAP[0]), rv + q))
      || [-180, -135, -90, -45, 0, 45, 90, 135, 180].some(q => watery(...point(0, u, rv + q)));
    // never ramp across a side road: it would pass through the low end
    const near = Math.round(rv / GAP[1]);
    for (let m = near - 2; m <= near + 2; m++) if (Math.abs(line(1, m).pos - rv) < 195 && exists(1, m, u)) no = true;
    flat.set(key, no);
  }
  const k = Math.min(1, Math.max(0, (175 - d) / 145));
  return no ? 0 : 7 * k * k * (3 - 2 * k);
}
// Junction flyovers: level 1 = north-south flies over, level 2 = east-west flies and north-south flies over that
const LOW = 6.5, HIGH = 12.5, FLAT = 32, junctions = new Map();
export function level(i, j) {
  const key = i + ',' + j;
  if (!junctions.has(key)) junctions.set(key, plan(i, j));
  return junctions.get(key).level;
}
function plan(i, j) {
  const none = { level: 0 }, chance = rand(i * 7 + 3, j * 13 + 5);
  if (chance > 0.35) return none;
  const A = line(0, i), B = line(1, j);
  // ramps must be back on the ground before the next crossing road
  const run = (axis, n, pos) => Math.min(line(axis, n - 1) && pos - line(axis, n - 1).pos, line(axis, n + 1).pos - pos) - FLAT - 16;
  const L = [run(1, j, B.pos), run(0, i, A.pos)];
  const top = chance < 0.18 && L[0] >= 140 && L[1] >= 95 ? 2 : 1;
  if (L[0] < 95 || Math.abs(B.pos - railPos(B.pos, A.pos)) < 300) return none;
  for (const axis of top === 2 ? [0, 1] : [0]) for (let k = -1; k <= 1; k += 0.25) {
    const along = (axis ? A.pos : B.pos) + k * (FLAT + L[axis]);
    const [x, z] = point(axis, axis ? B.pos : A.pos, along);
    if (!exists(axis, axis ? j : i, along) || riverDist(x, z) < 3 || isAirport(zone(Math.floor(x / 64), Math.floor(z / 64)))
      || massif(axis ? B.pos : along, axis ? along : A.pos)) return none;
  }
  return { level: top, L, at: [B.pos, A.pos] };
}
// height of the road on `axis`, at position `along` it
export function liftOf(axis, pos, along) {
  const i = Math.round(pos / GAP[axis]), n = Math.round(along / GAP[1 - axis]);
  let h = axis === 0 && line(0, i).width > 10 ? lift(along, pos) : 0;
  for (let m = n - 1; m <= n + 1; m++) {
    const a = axis ? m : i, b = axis ? i : m, lv = level(a, b);
    if (!lv || (axis === 1 && lv < 2)) continue;
    const q = junctions.get(a + ',' + b), height = axis === 0 && lv === 2 ? HIGH : LOW;
    const k = Math.min(1, Math.max(0, (FLAT + q.L[axis] - Math.abs(along - q.at[axis])) / q.L[axis]));
    h = Math.max(h, height * k * k * (3 - 2 * k));
  }
  return h;
}
// the highest deck the car can actually be standing on at its current height
export function deckAt(x, z, y = 0) {
  const [u, v] = warp(x, z);
  let best = 0;
  for (const axis of [0, 1]) {
    const across = axis ? v : u, l = line(axis, Math.round(across / GAP[axis]));
    const width = l.width === 10 && rural(x, z) ? 18 : l.width;
    if (Math.abs(across - l.pos) / stretch(axis, x, z) > width / 2 + 0.5) continue;
    const h = liftOf(axis, l.pos, axis ? u : v);
    if (h > best && h <= y + 2.5) best = h;
  }
  return best;
}
export function tunnelAt(x, z) {
  const [u, v] = warp(x, z), m = massif(v, u);
  return !!m && Math.abs(u - m.u) < 23 && Math.abs(v - m.v) < m.r * 0.7;
}
export function roadAt(x, z, skip) {
  const [u, v] = warp(x, z), best = { d: Math.abs(v - railPos(v, u)) - 6, axis: 3, width: 10, v, u };
  if (skip === 3) best.d = 1e9;
  for (let axis = 0; axis < 3; axis++) {
    if (axis === skip) continue;
    const across = axis === 0 ? u : axis === 1 ? v : (u + v) * R, along = axis === 0 ? v : axis === 1 ? u : (v - u) * R;
    const n = Math.round((across - (axis === 2 ? 300 : 0)) / GAP[axis]);
    for (let i = n - 1; i <= n + 1; i++) {
      const l = line(axis, i);
      if (l.width === 10 && rural(x, z)) l.width = 18;
      const d = Math.abs(across - l.pos) / stretch(axis, x, z) - l.width / 2;
      if (d < best.d && exists(axis, i, along)) Object.assign(best, { d, axis, width: l.width });
    }
  }
  return best;
}
// world position of the point at `t` along a line (inverts the warp)
export function point(axis, c, t) {
  const u = axis === 0 ? c : axis === 1 ? t : (c - t) * R, v = axis === 0 ? t : axis === 1 ? c : (c + t) * R;
  let x = u, z = v;
  for (let k = 0; k < 6; k++) { const [a, b] = warp(x, z); x += u - a; z += v - b; }
  return [x, z];
}
