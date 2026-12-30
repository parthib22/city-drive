// The city plan comes from seeded noise maps, so it never repeats and each seed differs
import { createNoise2D } from 'simplex-noise';
import { CFG } from './config.js';
import { roadAt, massif, warp, tunnelAt, railPos, line, GAP } from './roads.js';
const S = CFG.CHUNK_SIZE;
function seeded(n) {
  let a = (CFG.WORLD_SEED + n * 7919) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const land = createNoise2D(seeded(1)), urban = createNoise2D(seeded(2)), river = createNoise2D(seeded(3));
export function hash(x, z, salt = 0) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(CFG.WORLD_SEED + salt, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const nearSpawn = (cx, cz) => Math.abs(cx) <= 1 && Math.abs(cz) <= 1;
const isSea = (cx, cz) => !nearSpawn(cx, cz) && land(cx / 14, cz / 14) < -0.65;

// airports: some 8x8-chunk regions get a runway of random length and position
function airport(cx, cz) {
  const rx = Math.floor(cx / 8), rz = Math.floor(cz / 8);
  if (hash(rx, rz, 5) > 0.05) return null;
  const x = cx - rx * 8, z = cz - rz * 8, len = 3 + Math.floor(hash(rx, rz, 6) * 3);
  const x0 = Math.floor(hash(rx, rz, 7) * (8 - len)), z0 = 1 + Math.floor(hash(rx, rz, 8) * 5);
  if (x < x0 || x >= x0 + len) return null;
  for (let a = 0; a <= len; a += 0.5) for (const b of [0, 1, 2]) {
    const [u, v] = warp((rx * 8 + x0 + a) * S, (rz * 8 + z0 + b) * S), l = line(0, Math.round(u / GAP[0]));
    if ((l.width === 26 && Math.abs(u - l.pos) < 30) || Math.abs(v - railPos(v, u)) < 45) return null;
  }
  return z === z0 ? 'runway' : z === z0 + 1 ? 'terminal' : null;
}
function pickZone(cx, cz) {
  if (isSea(cx, cz)) return 'sea';
  if (nearSpawn(cx, cz)) return 'midrise';
  if (isSea(cx + 1, cz) && hash(cx, cz, 12) < 0.25) return 'docks';
  const a = airport(cx, cz);
  if (a) return a;
  const [mu, mv] = warp(cx * S + 32, cz * S + 32), m = massif(mv, mu);
  if (m && Math.hypot(mu - m.u, mv - m.v) < m.r + 90) return 'country';
  const r = hash(cx, cz), u = urban(cx / 14, cz / 14);
  if (u > 0.5) return 'downtown';
  if (u > 0.15) return r < 0.06 ? 'park' : 'midrise';
  if (u > -0.15) return r < 0.06 ? 'park' : 'houses';
  return r < 0.006 ? 'lake' : 'country';
}
const cache = new Map();
export function zone(cx, cz) {
  const key = cx + ',' + cz;
  let k = cache.get(key);
  if (!k) { if (cache.size > 4000) cache.clear(); cache.set(key, k = pickZone(cx, cz)); }
  return k;
}
// rivers follow the zero lines of a noise map; returns <1 inside water
export function riverDist(x, z) {
  return Math.hypot(x, z) < 120 ? 9 : Math.abs(river(x / 1400, z / 1400)) / 0.025;
}
export function mountain(x, z) {
  const [u, v] = warp(x, z), m = massif(v, u);
  if (!m) return 0;
  const d = Math.hypot(u - m.u, v - m.v) / m.r, a = Math.atan2(v - m.v, u - m.u);
  // a sharp cone with ridges running down from the summit
  return d < 1 ? 95 * Math.pow(1 - d, 1.15) * (1 + 0.22 * Math.abs(Math.sin(a * 4 + d * 3)) - 0.1 * Math.abs(Math.sin(a * 11))) : 0;
}
export function watery(x, z) {
  const cx = Math.floor(x / S), cz = Math.floor(z / S), k = zone(cx, cz);
  return k === 'sea' || riverDist(x, z) < 1.2 || (k === 'lake' && Math.hypot(x - cx * S - 32, z - cz * S - 32) < 17 + hash(cx, cz, 10) * 12);
}
export const nearWater = (x, z) => watery(x, z) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => watery(x + a * 9, z + b * 9) || watery(x + a * 18, z + b * 18));
const open = (x, z) => !['runway', 'terminal'].includes(zone(Math.floor(x / S), Math.floor(z / S)));
export function isRoad(x, z) {
  if (!open(x, z)) return false;
  const r = roadAt(x, z), sea = zone(Math.floor(x / S), Math.floor(z / S)) === 'sea';
  return r.d < 0 && !(sea && r.axis !== 3 && r.width < 20); // only highways and rail cross the sea
}
export function vertexHeight(x, z) {
  // banks slope down into the water
  const bank = Math.min(1, Math.max(0, (2.4 - riverDist(x, z)) / 1.6));
  if (watery(x, z)) return -6 * Math.max(0.55, bank);
  if (bank > 0) return -0.1 - 3.2 * bank;
  const h = mountain(x, z);
  if (h && tunnelAt(x, z)) return h; // the mountain stays whole over the tunnel
  const d = roadAt(x, z).d;
  if (d < 2.5) return -0.1; // ground never pokes through a road
  return h * Math.min(1, (d - 2.5) / 10);
}
export const isWater = (x, z) => !isRoad(x, z) && vertexHeight(x, z) < CFG.WATER_LEVEL;
