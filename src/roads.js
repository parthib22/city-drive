// Roads are lines in a warped (u,v) space, so they curve and meet at different angles
import { CFG } from './config.js';
import { watery } from './city.js';
const p = CFG.WORLD_SEED % 628 / 100, R = 0.7071;
const rand = (a, b) => { const s = Math.sin(a * 91.7 + b * 47.3 + p) * 43758.5453; return s - Math.floor(s); };
export const warp = (x, z) => [x + 30 * Math.sin(z / 130 + p) + 14 * Math.sin(x / 97 + z / 211),
  z + 30 * Math.sin(x / 150 + p * 2) + 14 * Math.sin(z / 83 + x / 190)];
// axis 0 runs north-south, 1 east-west, 2 is the diagonal expressway
export const GAP = [150, 165, 1400];
export function line(axis, i) {
  const pos = i * GAP[axis] + (axis < 2 ? (rand(i, axis) - 0.5) * 60 : 300);
  const width = axis === 2 || (axis === 0 && i % 5 === 0) ? 26 : rand(i, axis + 5) < 0.3 ? 18 : 10;
  return { pos, width };
}
export function massif(v, u) {
  const i = Math.round(u / GAP[0] / 5) * 5, k = Math.round(v / 720), cu = line(0, i).pos, cv = k * 720;
  if (rand(i + 3, k + 11) > 0.15 || Math.abs(cv - railPos(cv, cu)) < 280 || Math.hypot(cu, cv) < 600 || Math.abs((cu + cv) * R - line(2, Math.round(((cu + cv) * R - 300) / GAP[2])).pos) < 200) return null;
  return { u: cu, v: cv, r: 170 };
}
export function exists(axis, i, t) { // some street stretches are missing: bigger blocks
  const { width, pos } = line(axis, i);
  const u = axis === 0 ? pos : axis === 1 ? t : (pos - t) * R, v = axis === 0 ? t : axis === 1 ? pos : (pos + t) * R;
  const m = massif(v, u); // only the highway goes through a mountain
  if (m && !(axis === 0 && width > 20) && Math.hypot(u - m.u, v - m.v) < m.r + 20) return false;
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
      || [-180, -135, -90, -45, 0, 45, 90, 135, 180].some(q => watery(...point(0, u, rv + q)));
    flat.set(key, no);
  }
  const k = Math.min(1, Math.max(0, (175 - d) / 145));
  return no ? 0 : 7 * k * k * (3 - 2 * k);
}
export function deckAt(x, z) {
  const [u, v] = warp(x, z), l = line(0, Math.round(u / GAP[0]));
  return l.width > 10 && Math.abs(u - l.pos) < l.width / 2 + 0.5 ? lift(v, l.pos) : 0; // avenues and highways both fly over rail
}
export function tunnelAt(x, z) {
  const [u, v] = warp(x, z), m = massif(v, u);
  return !!m && Math.abs(u - m.u) < 17 && Math.abs(v - m.v) < m.r * 0.7;
}
export function roadAt(x, z, skip) {
  const [u, v] = warp(x, z), best = { d: Math.abs(v - railPos(v, u)) - 6, axis: 3, width: 10, v, u };
  if (skip === 3) best.d = 1e9;
  for (let axis = 0; axis < 3; axis++) {
    if (axis === skip) continue;
    const across = axis === 0 ? u : axis === 1 ? v : (u + v) * R, along = axis === 0 ? v : axis === 1 ? u : (v - u) * R;
    const n = Math.round((across - (axis === 2 ? 300 : 0)) / GAP[axis]);
    for (let i = n - 1; i <= n + 1; i++) {
      const l = line(axis, i), d = Math.abs(across - l.pos) - l.width / 2;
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
