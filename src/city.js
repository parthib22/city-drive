// The city plan comes from seeded noise maps, so it never repeats and each seed differs
import { createNoise2D } from 'simplex-noise';
import { CFG } from './config.js';
import { roadAt, massif, warp, tunnelAt, railPos, line, GAP, exists } from './roads.js';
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
const isSea = (cx, cz) => !nearSpawn(cx, cz) && land(cx / 14, cz / 14) < -0.65 &&
  [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([a, b]) => land((cx + a) / 14, (cz + b) / 14) < -0.58);

// airports: some 8x8-chunk regions get a runway of random length and position
export const isAirport = k => k === 'runway' || k === 'terminal' || k === 'airfield';
function airport(cx, cz) {
  const rx = Math.floor(cx / 24), rz = Math.floor(cz / 24);
  if (hash(rx, rz, 5) > 0.6 || urban((rx * 24 + 12) / 14, (rz * 24 + 12) / 14) > -0.1 || isSea(rx * 24 + 12, rz * 24 + 12)) return null;
  const x = cx - rx * 24 - 5, z = cz - rz * 24 - 8; // runway columns 0..9, rows 0..1, terminal row 2
  if (x < -1 || x > 10 || z < -1 || z > 3) return null;
  if (x >= 0 && x < 10 && (z === 0 || z === 1)) return 'runway';
  return z === 2 && x >= 3 && x < 7 ? 'terminal' : 'airfield';
}
function pickZone(cx, cz) {
  const field = !nearSpawn(cx, cz) && airport(cx, cz);
  if (field) return field;
  if (isSea(cx, cz)) return 'sea';
  if (nearSpawn(cx, cz)) return 'midrise';
  if (isSea(cx + 1, cz) && hash(cx, cz, 12) < 0.25) return 'docks';
  const [mu, mv] = warp(cx * S + 32, cz * S + 32), m = massif(mv, mu);
  if (m && Math.hypot(mu - m.u, mv - m.v) < m.r + 90) return 'country';
  const r = hash(cx, cz), u = urban(cx / 14, cz / 14);
  if (u > 0.5) return 'downtown';
  if (u > 0.15) return r < 0.06 ? 'park' : 'midrise';
  if (u > -0.15) return r < 0.06 ? 'park' : 'houses';
  return r < 0.015 && roadAt(cx * S + 32, cz * S + 32).d > 60 ? 'lake' : 'country';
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
  const n = river(x / 1400, z / 1400), d = Math.abs(n) / 0.025;
  if (Math.hypot(x, z) < 120) return 9;
  // where the noise only grazes zero it would leave a pond, so ignore it
  if (d < 2.5 && ![[220, 0], [-220, 0], [0, 220], [0, -220]].some(([a, b]) => river((x + a) / 1400, (z + b) / 1400) * n < 0 || Math.abs(river((x + a) / 1400, (z + b) / 1400)) < 0.025)) return 9;
  return d;
}
export function mountain(x, z) {
  const [u, v] = warp(x, z), m = massif(v, u);
  if (!m) return 0;
  const d = Math.hypot(u - m.u, v - m.v) / m.r, a = Math.atan2(v - m.v, u - m.u);
  // a sharp cone with ridges running down from the summit
  return d < 1 ? 95 * Math.pow(1 - d, 1.15) * (1 + 0.22 * Math.abs(Math.sin(a * 4 + d * 3)) - 0.1 * Math.abs(Math.sin(a * 11))) : 0;
}
// rail and road close together, or an airport: always dry ground
export function keepDry(x, z) {
  if (isAirport(zone(Math.floor(x / S), Math.floor(z / S)))) return true;
  const [u, v] = warp(x, z);
  if (Math.abs(v - railPos(v, u)) < 45 && roadAt(x, z, 3).d < 45) return true;
  const i = Math.round(u / GAP[0]), j = Math.round(v / GAP[1]), A = line(0, i), B = line(1, j);
  return Math.abs(u - A.pos) < A.width / 2 + 30 && Math.abs(v - B.pos) < B.width / 2 + 30 && exists(0, i, v) && exists(1, j, u);
}
const countryside = new Map();
export function rural(x, z) {
  const cx = Math.floor(x / S), cz = Math.floor(z / S), key = cx + ',' + cz;
  let k = countryside.get(key);
  if (k === undefined) {
    const [u, v] = warp(cx * S + 32, cz * S + 32), m = massif(v, u);
    k = urban(cx / 14, cz / 14) <= -0.15 || (!!m && Math.hypot(u - m.u, v - m.v) < m.r + 90);
    if (countryside.size > 4000) countryside.clear();
    countryside.set(key, k);
  }
  return k;
}
export function watery(x, z) {
  if (keepDry(x, z)) return false;
  const cx = Math.floor(x / S), cz = Math.floor(z / S), k = zone(cx, cz);
  const sea = zone(Math.floor((x + 16 * Math.sin(z / 31) + 7 * Math.sin(z / 11)) / S), Math.floor((z + 16 * Math.sin(x / 29) + 7 * Math.sin(x / 13)) / S)) === 'sea';
  const a = Math.atan2(z - cz * S - 32, x - cx * S - 32), h = hash(cx, cz, 10);
  const blob = (15 + h * 9) * (1 + 0.25 * Math.sin(3 * a + h * 9) + 0.15 * Math.sin(5 * a + h * 23));
  return sea || riverDist(x, z) < 1.2 || (k === 'lake' && Math.hypot(x - cx * S - 32, z - cz * S - 32) < blob);
}
export const nearWater = (x, z) => watery(x, z) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => watery(x + a * 9, z + b * 9) || watery(x + a * 18, z + b * 18));
const open = (x, z) => !isAirport(zone(Math.floor(x / S), Math.floor(z / S)));
export function isRoad(x, z) {
  if (!open(x, z)) return false;
  const r = roadAt(x, z), sea = zone(Math.floor(x / S), Math.floor(z / S)) === 'sea';
  return r.d < 0;
}
export function vertexHeight(x, z) {
  if (keepDry(x, z)) return roadAt(x, z).d < 2.5 ? -0.1 : 0;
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
